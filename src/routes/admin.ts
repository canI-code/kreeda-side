import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()

r.use('*', requireAuth)

async function requireAdmin(c: any) {
  const uid = c.get('userId')
  const db = await getDb()
  const user = await col(db, 'users').findOne({ id: uid })
  const email = String(user?.email || '').toLowerCase()
  const isAdmin = user?.is_admin === 1 || user?.is_admin === true || email.includes('admin')
  if (!isAdmin) return c.json({ error: 'forbidden' }, 403)
  return null
}

r.get('/coaches/pending', async (c) => {
  const guard = await requireAdmin(c)
  if (guard) return guard

  const db = await getDb()
  const rows = await col(db, 'coaches')
    .find({ is_verified: { $ne: 1 } })
    .sort({ created_at: -1 })
    .limit(50)
    .toArray()

  return c.json({ coaches: rows.map(r => ({ ...r, id: r._id })) })
})

r.post('/coaches/:id/verify', async (c) => {
  const guard = await requireAdmin(c)
  if (guard) return guard

  const id = c.req.param('id')
  const db = await getDb()

  const res = await col(db, 'coaches').updateOne(
    { _id: new ObjectId(id) },
    { $set: { is_verified: 1, verified: true, verified_at: new Date().toISOString() } }
  )

  if (!res.matchedCount) return c.json({ error: 'not found' }, 404)
  return c.json({ ok: true })
})

r.post('/coaches/:id/reject', async (c) => {
  const guard = await requireAdmin(c)
  if (guard) return guard

  const id = c.req.param('id')
  const db = await getDb()

  const res = await col(db, 'coaches').deleteOne({ _id: new ObjectId(id) })
  if (!res.deletedCount) return c.json({ error: 'not found' }, 404)
  return c.json({ ok: true })
})

export default r
