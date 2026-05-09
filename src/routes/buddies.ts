import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.get('/search', async (c) => {
  const uid = c.get('userId')!
  const q = c.req.query('q') || ''
  if (q.length < 3) return c.json({ users: [] })
  
  const db = await getDb()
  const users = await col(db, 'users').find({
    id: { $ne: uid },
    username: { $regex: q, $options: 'i' }
  }).limit(10).toArray()
  
  const ids = users.map(u => u.id)
  const profiles = await col(db, 'profiles').find({ user_id: { $in: ids } }).toArray()
  
  const mapped = users.map(u => {
    const p = profiles.find(p => p.user_id === u.id)
    return {
      id: u.id,
      username: u.username,
      display_name: u.display_name,
      avatar_url: p?.avatar_url || null,
      sport: p?.sport || null
    }
  })
  
  return c.json({ users: mapped })
})

r.post('/request', async (c) => {
  const uid = c.get('userId')!
  const { target_user_id } = await c.req.json<any>()
  if (uid === target_user_id) return c.json({ error: 'cannot buddy yourself' }, 400)
  
  const db = await getDb()
  
  // check existing
  const existing = await col(db, 'buddies').findOne({
    $or: [
      { user1_id: uid, user2_id: target_user_id },
      { user1_id: target_user_id, user2_id: uid }
    ]
  })
  if (existing) return c.json({ error: 'already buddies or pending' }, 400)
  
  await col(db, 'buddies').insertOne({
    user1_id: uid,
    user2_id: target_user_id,
    status: 'pending',
    created_at: new Date().toISOString()
  })
  
  const u = await col(db, 'users').findOne({ id: uid })
  await col(db, 'notifications').insertOne({
    user_id: target_user_id,
    kind: 'buddy_request',
    title: 'New Buddy Request',
    body: `${u?.username || 'Someone'} wants to be your buddy.`,
    created_at: new Date().toISOString()
  })
  
  return c.json({ ok: true })
})

r.post('/accept', async (c) => {
  const uid = c.get('userId')!
  const { source_user_id } = await c.req.json<any>()
  
  const db = await getDb()
  await col(db, 'buddies').updateOne(
    { user1_id: source_user_id, user2_id: uid, status: 'pending' },
    { $set: { status: 'accepted', updated_at: new Date().toISOString() } }
  )
  return c.json({ ok: true })
})

r.get('/', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  
  const f1 = await col(db, 'buddies').find({ user1_id: uid }).toArray()
  const f2 = await col(db, 'buddies').find({ user2_id: uid }).toArray()
  
  const list = []
  for (const f of f1) list.push({ buddy_id: f.user2_id, status: f.status, is_sender: true })
  for (const f of f2) list.push({ buddy_id: f.user1_id, status: f.status, is_sender: false })
  
  if (list.length === 0) return c.json({ buddies: [] })
  
  const ids = list.map(x => x.buddy_id)
  const users = await col(db, 'users').find({ id: { $in: ids } }).toArray()
  const profiles = await col(db, 'profiles').find({ user_id: { $in: ids } }).toArray()
  
  const mapped = list.map(l => {
    const u = users.find(u => u.id === l.buddy_id)
    const p = profiles.find(p => p.user_id === l.buddy_id)
    return {
      user_id: l.buddy_id,
      username: u?.username,
      avatar_url: p?.avatar_url || null,
      sport: p?.sport || null,
      status: l.status,
      is_sender: l.is_sender
    }
  })
  
  return c.json({ buddies: mapped })
})

export default r
