import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { recomputeJourneyScore, scoreToLevel } from '../lib/badges'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.get('/', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const rows = await col(db, 'badges').find({ user_id: uid }).sort({ earned_at: -1 }).toArray()
  return c.json({ badges: rows })
})

r.get('/score', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  let s = await col(db, 'journey_score').findOne({ user_id: uid })
  if (!s) s = await recomputeJourneyScore(db, uid) as any
  const sportRows = await col(db, 'sport_scores').find({ user_id: uid }).toArray()
  return c.json({ overall: s, level: scoreToLevel(s?.score || 0), sport_scores: sportRows })
})

r.post('/recompute', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const overall = await recomputeJourneyScore(db, uid)
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  if (profile?.sport) await recomputeJourneyScore(db, uid, profile.sport)
  if (profile?.secondary_sport) await recomputeJourneyScore(db, uid, profile.secondary_sport)
  return c.json({ ok: true, overall })
})

export default r
