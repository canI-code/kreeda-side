import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.get('/', async (c) => {
  const uid = c.get('userId')!
  const limit = Math.min(50, Number(c.req.query('limit')) || 20)
  const db = await getDb()
  
  const rows = await col(db, 'notifications').find({ user_id: uid }).sort({ created_at: -1 }).limit(limit).toArray()
  return c.json({ notifications: rows.map(r => ({ ...r, id: r._id })) })
})

r.post('/read', async (c) => {
  const uid = c.get('userId')!
  const { id } = await c.req.json<any>()
  const db = await getDb()
  
  if (id) {
    await col(db, 'notifications').updateOne(
      { _id: new ObjectId(id), user_id: uid },
      { $set: { read_at: new Date().toISOString() } }
    )
  } else {
    await col(db, 'notifications').updateMany(
      { user_id: uid, read_at: null },
      { $set: { read_at: new Date().toISOString() } }
    )
  }
  return c.json({ ok: true })
})

export default r
