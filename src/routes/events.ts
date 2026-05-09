import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col, ObjectId } from '../lib/mongo'
import { scrapeUpcomingEvents } from '../agents'
import { recomputeJourneyScore } from '../lib/badges'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

function toISODate(d: Date) {
  return d.toISOString().split('T')[0]
}

function getEventWindow() {
  const now = new Date()
  const start = new Date()
  const end = new Date(now.getFullYear() + 1, now.getMonth(), 0)
  return { start: toISODate(start), end: toISODate(end) }
}

async function upsertEvents(env: Bindings, db: any, sport: string) {
  const events = await scrapeUpcomingEvents(env, sport)
  const { start, end } = getEventWindow()
  let inserted = 0

  for (const e of events) {
    // Resilience: normalize AI keys
    const title = e.title || e.event_name
    let dateStr = e.event_date || e.date
    if (!title || !dateStr) continue
    
    // Normalize date format if it's just month-day
    if (!/^\d{4}/.test(dateStr)) dateStr = '2026-' + dateStr

    // Basic date window filtering
    if (dateStr < start || dateStr > end) continue

    const existing = await col(db, 'events').findOne({ title, event_date: dateStr })
    if (existing) continue

    await col(db, 'events').insertOne({
      title,
      overview: e.description || e.overview || '',
      description: e.description || e.overview || '',
      sport: e.sport || sport,
      sub_sport: e.sub_sport || null,
      event_date: dateStr,
      city: e.city || e.location || null,
      state: e.state || null,
      registration_url: e.registration_url || e.url || null,
      is_ai_scraped: true,
      created_at: new Date().toISOString()
    })
    inserted++
  }

  await col(db, 'event_meta').updateOne(
    { key: `last_scraped_${sport}` },
    { $set: { key: `last_scraped_${sport}`, at: new Date().toISOString() } },
    { upsert: true }
  )

  return inserted
}

r.post('/refresh', async (c) => {
  const sportReq = c.req.query('sport')
  const sports = (sportReq && sportReq !== 'all') ? [sportReq] : ['athletics', 'badminton', 'table_tennis']
  const db = await getDb()
  let inserted = 0
  for (const s of sports) {
    inserted += await upsertEvents(c.env, db, s)
  }
  return c.json({ ok: true, inserted })
})

r.get('/', async (c) => {
  const sportReq = c.req.query('sport')
  const db = await getDb()
  const { start, end } = getEventWindow()

  const filter: any = { event_date: { $gte: start, $lte: end } }
  if (sportReq && sportReq !== 'all') {
    filter.sport = sportReq
  } else {
    filter.sport = { $in: ['athletics', 'badminton', 'table_tennis'] }
  }

  let rows = await col(db, 'events').find(filter).sort({ event_date: 1 }).limit(100).toArray()

  if (rows.length === 0) {
    // auto-refresh if empty
    const sports = (sportReq && sportReq !== 'all') ? [sportReq] : ['athletics', 'badminton', 'table_tennis']
    for (const s of sports) {
      await upsertEvents(c.env, db, s)
    }
    rows = await col(db, 'events').find(filter).sort({ event_date: 1 }).limit(100).toArray()
  }

  const mapped = rows.map(r => ({ ...r, id: r._id }))
  return c.json({ events: mapped })
})

r.get('/:id', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  const ev = await col(db, 'events').findOne({ _id: new ObjectId(id) })
  if (!ev) return c.json({ error: 'not found' }, 404)
  
  const sub = await col(db, 'event_submissions').findOne({ user_id: uid, event_id: new ObjectId(id) })
  return c.json({ event: { ...ev, id: ev._id }, submission: sub ? { ...sub, id: sub._id } : null })
})

r.post('/:id/set-goal', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  
  const ev = await col(db, 'events').findOne({ _id: new ObjectId(id) })
  if (!ev) return c.json({ error: 'not found' }, 404)
  
  // Check if goal already exists for this event
  const existing = await col(db, 'goals').findOne({ user_id: uid, event_id: ev._id })
  if (existing) return c.json({ ok: true, goal_id: existing._id })
  
  const ins = await col(db, 'goals').insertOne({
    user_id: uid,
    title: ev.title,
    event_id: ev._id,
    target_date: ev.event_date,
    target_metric: null,
    sport: ev.sport,
    created_at: new Date().toISOString()
  })
  
  return c.json({ ok: true, goal_id: ins.insertedId.toString() })
})

r.post('/:id/submit', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const b = await c.req.json<any>()
  const db = await getDb()
  
  const ev = await col(db, 'events').findOne({ _id: new ObjectId(id) })
  if (!ev) return c.json({ error: 'not found' }, 404)
  
  const res = await col(db, 'event_submissions').updateOne(
    { user_id: uid, event_id: new ObjectId(id) },
    { 
      $set: {
        activity_id: b.activity_id || null,
        result_metric: Number(b.result_metric) || 0,
        result_proof_url: b.proof_url || null,
        updated_at: new Date().toISOString()
      },
      $setOnInsert: { created_at: new Date().toISOString() }
    },
    { upsert: true }
  )
  
  await col(db, 'behavior_log').insertOne({
    user_id: uid,
    event: 'event_submission',
    meta_json: JSON.stringify({ event_id: id, metric: b.result_metric }),
    created_at: new Date().toISOString()
  })

  // Recompute journey score — event submissions are worth 60 pts each
  await recomputeJourneyScore(db, uid)
  // Also recompute sport-specific score if event has a sport
  if (ev.sport) await recomputeJourneyScore(db, uid, ev.sport)

  return c.json({ ok: true })
})

r.get('/:id/leaderboard', async (c) => {
  const id = c.req.param('id')
  const db = await getDb()
  const ev = await col(db, 'events').findOne({ _id: new ObjectId(id) })
  if (!ev) return c.json({ error: 'not found' }, 404)
  
  const limit = Math.min(50, Number(c.req.query('limit')) || 10)
  // assuming sort desc for result_metric (distance), but could be asc (time). default desc.
  const submissions = await col(db, 'event_submissions').find({ event_id: new ObjectId(id) }).sort({ result_metric: -1 }).limit(limit).toArray()
  const userIds = submissions.map(s => s.user_id)
  
  const profiles = await col(db, 'profiles').find({ user_id: { $in: userIds } }).toArray()
  const users = await col(db, 'users').find({ id: { $in: userIds } }).toArray()
  
  const mapped = submissions.map((s, i) => {
    const prof = profiles.find(p => p.user_id === s.user_id)
    const u = users.find(u => u.id === s.user_id)
    return {
      rank: i + 1,
      user_id: s.user_id,
      username: u?.username || 'User',
      avatar_url: prof?.avatar_url || null,
      result: s.result_metric
    }
  })
  
  return c.json({ leaderboard: mapped, metric_label: ev.metric_label || 'Result' })
})

export default r
