import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.get('/', async (c) => {
  const sport = c.req.query('sport')
  const city = c.req.query('city')
  const verified = c.req.query('verified')
  const db = await getDb()
  
  const filter: any = {}
  if (verified === 'true') filter.is_verified = 1
  if (sport) filter.sport = sport
  if (city) filter.city = { $regex: `^${city}$`, $options: 'i' }
  
  const rows = await col(db, 'coaches').find(filter).sort({ rating: -1 }).limit(20).toArray()
  return c.json({ coaches: rows.map(r => ({ ...r, id: r._id })) })
})

r.post('/register', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()

  const db = await getDb()

  const doc = {
    user_id: uid,
    display_name: b.display_name || 'Coach',
    sport: Array.isArray(b.sports) && b.sports.length ? b.sports[0] : null,
    sports: Array.isArray(b.sports) ? b.sports : [],
    city: b.city || null,
    state: b.state || null,
    hourly_fee_inr: Number(b.hourly_fee_inr) || null,
    contact_email: b.contact_email || null,
    bio: b.bio || null,
    rating: 4.5,
    verified: false,
    is_verified: 0,
    created_at: new Date().toISOString()
  }

  const res = await col(db, 'coaches').insertOne(doc)
  return c.json({ ok: true, id: res.insertedId })
})

r.get('/:id', async (c) => {
  const id = c.req.param('id')
  const db = await getDb()
  const coach = await col(db, 'coaches').findOne({ _id: new ObjectId(id) })
  if (!coach) return c.json({ error: 'not found' }, 404)
  
  const reviews = await col(db, 'coach_reviews').find({ coach_id: new ObjectId(id) }).sort({ created_at: -1 }).limit(5).toArray()
  const userIds = reviews.map(r => r.user_id)
  const users = await col(db, 'users').find({ id: { $in: userIds } }).toArray()
  
  const mappedRev = reviews.map(r => {
    const u = users.find(u => u.id === r.user_id)
    return { ...r, id: r._id, username: u?.username || 'User' }
  })
  
  return c.json({ coach: { ...coach, id: coach._id }, reviews: mappedRev })
})

r.get('/me/requests', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()

  const rows = await col(db, 'coach_requests')
    .find({ user_id: uid })
    .sort({ created_at: -1 })
    .limit(20)
    .toArray()

  const coachIds = rows.map(r => r.coach_id)
  const coaches = await col(db, 'coaches')
    .find({ _id: { $in: coachIds } })
    .toArray()

  const mapped = rows.map(r => {
    const coach = coaches.find(c => String(c._id) === String(r.coach_id))
    return {
      ...r,
      id: r._id,
      display_name: coach?.display_name || 'Coach'
    }
  })

  return c.json({ requests: mapped })
})

r.post('/:id/request', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const { preferred_date, message } = await c.req.json<any>()

  const db = await getDb()
  const coach = await col(db, 'coaches').findOne({ _id: new ObjectId(id) })
  if (!coach) return c.json({ error: 'not found' }, 404)

  await col(db, 'coach_requests').insertOne({
    user_id: uid,
    coach_id: new ObjectId(id),
    preferred_date: preferred_date || null,
    message: message || '',
    status: 'sent',
    created_at: new Date().toISOString()
  })

  return c.json({ ok: true })
})

r.post('/:id/contact', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const { message } = await c.req.json<any>()
  
  const db = await getDb()
  await col(db, 'coach_inquiries').insertOne({
    user_id: uid,
    coach_id: new ObjectId(id),
    message: message || '',
    status: 'sent',
    created_at: new Date().toISOString()
  })
  return c.json({ ok: true })
})

export default r
