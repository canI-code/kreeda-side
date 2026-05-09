import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.get('/global', async (c) => {
  const sport = c.req.query('sport')
  const db = await getDb()
  
  let scores
  if (sport) {
    scores = await col(db, 'sport_scores').find({ sport }).sort({ score: -1 }).limit(50).toArray()
  } else {
    scores = await col(db, 'journey_score').find({}).sort({ score: -1 }).limit(50).toArray()
  }
  
  const userIds = scores.map(s => s.user_id)
  const users = await col(db, 'users').find({ id: { $in: userIds } }).toArray()
  const profiles = await col(db, 'profiles').find({ user_id: { $in: userIds } }).toArray()
  
  const mapped = scores.map((s, i) => {
    const u = users.find(u => u.id === s.user_id)
    const p = profiles.find(p => p.user_id === s.user_id)
    return {
      rank: i + 1,
      user_id: s.user_id,
      username: u?.username || 'User',
      avatar_url: p?.avatar_url || null,
      score: s.score,
      level: s.level
    }
  })
  
  return c.json({ leaderboard: mapped, sport: sport || 'overall' })
})

r.get('/buddies', async (c) => {
  const uid = c.get('userId')!
  const sport = c.req.query('sport')
  const db = await getDb()
  
  const f1 = await col(db, 'buddies').find({ user1_id: uid, status: 'accepted' }).toArray()
  const f2 = await col(db, 'buddies').find({ user2_id: uid, status: 'accepted' }).toArray()
  const friendIds = [uid, ...f1.map(f => f.user2_id), ...f2.map(f => f.user1_id)]
  
  let scores
  if (sport) {
    scores = await col(db, 'sport_scores').find({ user_id: { $in: friendIds }, sport }).sort({ score: -1 }).toArray()
  } else {
    scores = await col(db, 'journey_score').find({ user_id: { $in: friendIds } }).sort({ score: -1 }).toArray()
  }
  
  const users = await col(db, 'users').find({ id: { $in: friendIds } }).toArray()
  const profiles = await col(db, 'profiles').find({ user_id: { $in: friendIds } }).toArray()
  
  const mapped = scores.map((s, i) => {
    const u = users.find(u => u.id === s.user_id)
    const p = profiles.find(p => p.user_id === s.user_id)
    return {
      rank: i + 1,
      user_id: s.user_id,
      username: u?.username || 'User',
      avatar_url: p?.avatar_url || null,
      score: s.score,
      level: s.level
    }
  })
  
  return c.json({ leaderboard: mapped, sport: sport || 'overall' })
})

export default r
