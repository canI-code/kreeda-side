import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.get('/', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  
  const parts = await col(db, 'challenge_participants').find({ user_id: uid }).toArray()
  const cids = parts.map(p => p.challenge_id)
  
  const active = await col(db, 'challenges').find({
    _id: { $in: cids },
    end_date: { $gte: new Date().toISOString() }
  }).toArray()
  
  const mapped = active.map(a => {
    const p = parts.find(p => p.challenge_id.equals(a._id))
    return { ...a, id: a._id, progress: p?.progress_metric || 0 }
  })
  return c.json({ challenges: mapped })
})

r.post('/', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()
  const db = await getDb()
  
  const ins = await col(db, 'challenges').insertOne({
    creator_id: uid,
    title: b.title || 'Group Challenge',
    sport: b.sport || 'athletics',
    target_metric: b.target_metric || 0,
    metric_type: b.metric_type || 'distance_km',
    start_date: b.start_date || new Date().toISOString(),
    end_date: b.end_date || new Date(Date.now() + 7 * 86400000).toISOString(),
    created_at: new Date().toISOString()
  })
  
  await col(db, 'challenge_participants').insertOne({
    challenge_id: ins.insertedId,
    user_id: uid,
    joined_at: new Date().toISOString()
  })
  
  return c.json({ ok: true, challenge_id: ins.insertedId })
})

r.post('/:id/join', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  
  const ch = await col(db, 'challenges').findOne({ _id: new ObjectId(id) })
  if (!ch) return c.json({ error: 'not found' }, 404)
  
  await col(db, 'challenge_participants').updateOne(
    { challenge_id: new ObjectId(id), user_id: uid },
    { $setOnInsert: { joined_at: new Date().toISOString() } },
    { upsert: true }
  )
  return c.json({ ok: true })
})

r.get('/:id', async (c) => {
  const id = c.req.param('id')
  const db = await getDb()
  const ch = await col(db, 'challenges').findOne({ _id: new ObjectId(id) })
  if (!ch) return c.json({ error: 'not found' }, 404)
  
  const parts = await col(db, 'challenge_participants').find({ challenge_id: new ObjectId(id) }).sort({ progress_metric: -1 }).toArray()
  const uids = parts.map(p => p.user_id)
  const users = await col(db, 'users').find({ id: { $in: uids } }).toArray()
  
  const leaderboard = parts.map((p, i) => {
    const u = users.find(u => u.id === p.user_id)
    return {
      rank: i + 1,
      user_id: p.user_id,
      username: u?.username || 'User',
      progress: p.progress_metric
    }
  })
  
  return c.json({ challenge: { ...ch, id: ch._id }, leaderboard })
})

// Progress is automatically updated by a cron or hooks in activities, 
// but we allow manual sync here for testing/simplicity.
r.post('/:id/sync', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  
  const ch = await col(db, 'challenges').findOne({ _id: new ObjectId(id) })
  if (!ch) return c.json({ error: 'not found' }, 404)
  
  const acts = await col(db, 'activities').find({
    user_id: uid,
    sport: ch.sport,
    started_at: { $gte: ch.start_date, $lte: ch.end_date }
  }).toArray()
  
  let val = 0
  if (ch.metric_type === 'distance_km') val = acts.reduce((s, a) => s + (a.distance_m || 0) / 1000, 0)
  if (ch.metric_type === 'duration_min') val = acts.reduce((s, a) => s + (a.duration_sec || 0) / 60, 0)
  if (ch.metric_type === 'sessions') val = acts.length
  
  await col(db, 'challenge_participants').updateOne(
    { challenge_id: new ObjectId(id), user_id: uid },
    { $set: { progress_metric: val, updated_at: new Date().toISOString() } }
  )
  return c.json({ ok: true, progress: val })
})

export default r
