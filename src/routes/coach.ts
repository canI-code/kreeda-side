import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { coachReply } from '../agents'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.get('/history', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const rows = await col(db, 'chat_history').find({ user_id: uid }).sort({ created_at: -1 }).limit(50).toArray()
  return c.json({ history: rows.reverse().map(r => ({ ...r, id: r._id })) })
})

r.post('/ask', async (c) => {
  const uid = c.get('userId')!
  const { question } = await c.req.json<any>()
  if (!question) return c.json({ error: 'question required' }, 400)
  
  const db = await getDb()
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  const recent = await col(db, 'activities').find({ user_id: uid }).sort({ started_at: -1 }).limit(5).toArray()
  
  const historyRows = await col(db, 'chat_history').find({ user_id: uid }).sort({ created_at: -1 }).limit(8).toArray()
  const history = historyRows.reverse().flatMap(h => [
    { role: 'user', content: h.user_msg },
    { role: 'assistant', content: h.ai_reply }
  ]) as Array<{ role: 'user'|'assistant'|'system', content: string }>

  const { text, refused, provider } = await coachReply(c.env, { profile, recent, question, history })

  const ins = await col(db, 'chat_history').insertOne({
    user_id: uid,
    user_msg: question,
    ai_reply: text,
    refused: refused ? 1 : 0,
    created_at: new Date().toISOString()
  })

  return c.json({ id: ins.insertedId, text, refused, provider })
})

export default r
