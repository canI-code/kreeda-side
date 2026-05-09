import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()

r.get('/:username', async (c) => {
  const username = c.req.param('username')
  const db = await getDb()
  
  const user = await col(db, 'users').findOne({ username })
  if (!user) return c.json({ error: 'not found' }, 404)
  
  const profile = await col(db, 'profiles').findOne({ user_id: user.id })
  if (!profile || profile.public_profile !== 1) {
    return c.json({ error: 'profile is private or incomplete' }, 403)
  }
  
  const score = await col(db, 'journey_score').findOne({ user_id: user.id })
  const badges = await col(db, 'badges').find({ user_id: user.id }).sort({ earned_at: -1 }).limit(10).toArray()
  const recent = await col(db, 'activities').find({ user_id: user.id }).sort({ started_at: -1 }).limit(5).toArray()
  
  return c.json({
    username: user.username,
    display_name: user.display_name,
    sport: profile.sport,
    secondary_sport: profile.secondary_sport,
    avatar_url: profile.avatar_url,
    bio: profile.ai_profile_summary,
    score: score?.score || 0,
    level: score?.level || 'Rookie',
    recent_badges: badges,
    recent_activities: recent.map(a => ({ sport: a.sport, distance_m: a.distance_m, duration_sec: a.duration_sec, started_at: a.started_at }))
  })
})

export default r
