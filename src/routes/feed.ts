import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { generateFeedTip } from '../agents'
import { SPORTS } from '../lib/sports'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

// 80% sport-specific, 10% complementary, 10% general Indian sports news.
r.get('/', async (c) => {
  const uid = c.get('userId')!
  const limit = Math.min(40, Number(c.req.query('limit')) || 12)
  const offset = Number(c.req.query('offset')) || 0
  const db = await getDb()
  
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  const sport = profile?.sport || 'athletics'
  const complementary = sport === 'athletics' ? 'badminton' : sport === 'badminton' ? 'table_tennis' : 'athletics'

  const items: any[] = []

  // AI tip
  try { for (const tip of await generateFeedTip(c.env, profile)) items.push({ ...tip, ts: Date.now() }) } catch {}

  // Sport-specific events upcoming
  const todayDate = new Date().toISOString().split('T')[0]
  const evs = await col(db, 'events').find({
    sport,
    event_date: { $gte: todayDate }
  }).sort({ event_date: 1 }).limit(4).toArray()
  for (const e of evs) items.push({ kind: 'event', sport: e.sport, title: e.title, body: `${e.city || ''} • ${e.event_date}`, ref: 'event:' + e._id })

  // Sport-specific news
  const newsSport = await col(db, 'news_items').find({
    sport_tags: { $regex: sport, $options: 'i' }
  }).sort({ published_at: -1 }).limit(3).toArray()
  for (const n of newsSport) items.push({ kind: 'news', sport, title: n.title, body: n.summary, ref: 'news:' + n._id, tag: n.is_ai_generated ? 'AI' : null, source: n.source, url: n.source_url })

  // Complementary sport (10%)
  const compRow = await col(db, 'news_items').aggregate([
    { $match: { sport_tags: { $regex: complementary, $options: 'i' } } },
    { $sample: { size: 1 } }
  ]).toArray()
  if (compRow.length > 0) items.push({ kind: 'complementary', sport: complementary, title: compRow[0].title, body: compRow[0].summary, tag: compRow[0].is_ai_generated ? 'AI' : null, ref: 'news:' + compRow[0]._id })

  // General Indian sports news (10%)
  const genRow = await col(db, 'news_items').find({
    sport_tags: { $regex: 'india|general', $options: 'i' }
  }).sort({ published_at: -1 }).limit(1).toArray()
  if (genRow.length > 0) items.push({ kind: 'news', sport: 'general', title: genRow[0].title, body: genRow[0].summary, tag: genRow[0].is_ai_generated ? 'AI' : null, ref: 'news:' + genRow[0]._id })

  // Coach nudge if recent missed adherence
  const missed = await col(db, 'plan_adherence').countDocuments({
    user_id: uid,
    status: 'pending',
    scheduled_date: { $lt: todayDate }
  })
  if (missed > 0) items.push({ kind: 'nudge', sport, title: 'Get back on track', body: `${missed} planned session(s) pending. A 15-min easy session today restarts your streak.`, tag: 'AI' })

  // Phase 3: notifications shortcuts
  const notif = await col(db, 'notifications').find({
    user_id: uid,
    read_at: { $exists: false }
  }).sort({ created_at: -1 }).limit(2).toArray()
  for (const n of notif) items.push({ kind: 'notification', sport, title: n.title, body: n.body, ref: n.ref, sport_label: (SPORTS as any)[sport]?.label })

  // Pagination across the assembled list
  const sliced = items.slice(offset, offset + limit)
  return c.json({ items: sliced, total: items.length, sport_primary: sport, sport_complementary: complementary })
})

r.post('/interaction', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()
  const db = await getDb()
  await col(db, 'feed_interactions').insertOne({
    user_id: uid,
    item_kind: b.kind || 'unknown',
    item_ref: b.ref || null,
    action: b.action || 'view',
    created_at: new Date().toISOString()
  })
  return c.json({ ok: true })
})

export default r
