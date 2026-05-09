import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.post('/', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()
  const db = await getDb()
  const ins = await col(db, 'pose_sessions').insertOne({
    user_id: uid,
    activity_type: b.activity_type || 'squat',
    rep_count: Number(b.rep_count) || 0,
    average_score: Number(b.average_score) || 0,
    issues_json: JSON.stringify(b.issues || []),
    created_at: new Date().toISOString()
  })
  return c.json({ ok: true, session_id: ins.insertedId })
})

r.get('/', async (c) => {
  const uid = c.get('userId')!
  const limit = Math.min(20, Number(c.req.query('limit')) || 10)
  const db = await getDb()
  const rows = await col(db, 'pose_sessions').find({ user_id: uid }).sort({ created_at: -1 }).limit(limit).toArray()
  const mapped = rows.map(r => ({ ...r, id: r._id, issues: r.issues_json ? JSON.parse(r.issues_json) : [] }))
  return c.json({ sessions: mapped })
})

export default r
