import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { evaluateActivityBadges, evaluateStreakBadges, recomputeJourneyScore } from '../lib/badges'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

function calcCalories(distance_m: number, duration_sec: number, weight_kg: number, type: string): number {
  if (!duration_sec) return 0
  const hours = duration_sec / 3600
  const w = weight_kg || 65
  const speed = (distance_m / 1000) / Math.max(hours, 0.0001)
  let met = 6
  if (type === 'run') met = speed > 12 ? 11 : speed > 9 ? 9.8 : speed > 6 ? 8.3 : 6
  else if (type === 'cycle') met = speed > 25 ? 10 : speed > 18 ? 7.5 : 5.5
  else if (type === 'walk') met = 3.5
  return Math.round(met * w * hours)
}

r.post('/', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()
  const db = await getDb()
  const profile = await col(db, 'profiles').findOne({ user_id: uid }, { projection: { weight_kg: 1, sport: 1 } })
  
  const weight = profile?.weight_kg || 65
  const sport = b.sport || profile?.sport || 'athletics'
  const type = b.type || 'run'
  const distance_m = Number(b.distance_m) || 0
  const duration_sec = Number(b.duration_sec) || 0
  const avg_speed_kmh = duration_sec > 0 ? Math.round(((distance_m / 1000) / (duration_sec / 3600)) * 100) / 100 : 0
  const avg_pace_sec_per_km = distance_m > 0 ? Math.round(duration_sec / (distance_m / 1000)) : 0
  const calories = b.calories ?? calcCalories(distance_m, duration_sec, weight, type)
  const started_at = b.started_at || new Date(Date.now() - duration_sec * 1000).toISOString()
  const ended_at = b.ended_at || new Date().toISOString()

  const ins = await col(db, 'activities').insertOne({
    user_id: uid,
    sport,
    type,
    started_at,
    ended_at,
    duration_sec,
    distance_m,
    avg_pace_sec_per_km,
    avg_speed_kmh,
    calories,
    route_json: JSON.stringify(b.route || []),
    splits_json: JSON.stringify(b.splits || []),
    notes: b.notes || null,
    created_at: new Date().toISOString()
  })
  const id = ins.insertedId

  const earned = await evaluateActivityBadges(db, uid, { distance_m, type, avg_pace_sec_per_km })
  const streak = await evaluateStreakBadges(db, uid)
  const score = await recomputeJourneyScore(db, uid)
  await recomputeJourneyScore(db, uid, sport)

  // Notification on milestone badge
  const notifDocs = []
  for (const bd of [...earned, ...streak]) {
    notifDocs.push({
      user_id: uid,
      kind: 'badge',
      title: bd.title + ' earned!',
      body: bd.description,
      ref: 'badge:' + bd.code,
      created_at: new Date().toISOString()
    })
  }
  if (notifDocs.length > 0) {
    await col(db, 'notifications').insertMany(notifDocs)
  }

  return c.json({ ok: true, activity_id: id, badges: [...earned, ...streak], score, summary: { distance_m, duration_sec, avg_pace_sec_per_km, avg_speed_kmh, calories } })
})

r.get('/', async (c) => {
  const uid = c.get('userId')!
  const limit = Math.min(50, Number(c.req.query('limit')) || 20)
  const offset = Number(c.req.query('offset')) || 0
  const db = await getDb()
  const rows = await col(db, 'activities')
    .find({ user_id: uid })
    .project({ route_json: 0, splits_json: 0 })
    .sort({ started_at: -1 })
    .skip(offset)
    .limit(limit)
    .toArray()
  
  const mapped = rows.map(r => ({ ...r, id: r._id }))
  return c.json({ activities: mapped })
})

r.get('/:id', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  const a = await col(db, 'activities').findOne({ _id: new ObjectId(id), user_id: uid })
  if (!a) return c.json({ error: 'not found' }, 404)
  return c.json({ activity: { ...a, id: a._id, route: a.route_json ? JSON.parse(a.route_json) : [], splits: a.splits_json ? JSON.parse(a.splits_json) : [] } })
})

export default r
