import { Hono } from 'hono'
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import { z } from 'zod'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { sha256 } from '../lib/crypto'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
})

function genId() {
  return crypto.randomUUID()
}

// Generate token & set cookie
async function createSession(c: any, userId: string) {
  const token = crypto.randomUUID() + crypto.randomUUID()
  const db = await getDb()
  const d = new Date()
  d.setDate(d.getDate() + 30) // 30 days
  await col(db, 'sessions').insertOne({
    user_id: userId,
    token,
    expires_at: d.toISOString(),
    created_at: new Date().toISOString()
  })
  setCookie(c, 'kreeda_session', token, {
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: 30 * 86400
  })
}

r.post('/signup', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) return c.json({ error: 'invalid email or password (min 6 chars)' }, 400)

  const { email, password } = parsed.data
  const db = await getDb()
  const existing = await col(db, 'users').findOne({ email })
  if (existing) return c.json({ error: 'email already in use' }, 400)

  const hash = await sha256(password)
  const username = email.split('@')[0] + Math.floor(Math.random() * 1000)
  const uid = genId()

  await col(db, 'users').insertOne({
    id: uid,
    email,
    password_hash: hash,
    username,
    display_name: email.split('@')[0],
    created_at: new Date().toISOString()
  })

  await createSession(c, uid)
  return c.json({ ok: true, user_id: uid, username })
})

r.post('/login', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) return c.json({ error: 'invalid request' }, 400)

  const { email, password } = parsed.data
  const hash = await sha256(password)
  
  const db = await getDb()
  const user = await col(db, 'users').findOne({ email, password_hash: hash })
  if (!user) return c.json({ error: 'invalid credentials' }, 401)

  await createSession(c, user.id)
  return c.json({ ok: true, user_id: user.id })
})

// === Real Google OAuth Implementation ===

r.get('/oauth/google', (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID
  const redirectUri = `${new URL(c.req.url).origin}/api/auth/oauth/google/callback`
  const scope = 'openid email profile'
  const state = crypto.randomUUID()
  
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', scope)
  url.searchParams.set('state', state)
  url.searchParams.set('access_type', 'offline')

  setCookie(c, 'oauth_state', state, { path: '/', httpOnly: true, secure: true, maxAge: 600 })
  return c.redirect(url.toString())
})

r.get('/oauth/google/callback', async (c) => {
  const code = c.req.query('code')
  const state = c.req.query('state')
  const cookieState = getCookie(c, 'oauth_state')

  if (!code || state !== cookieState) {
    return c.html('<html><body>Invalid state or code. <a href="/#login">Go back</a></body></html>', 400)
  }

  const clientId = c.env.GOOGLE_CLIENT_ID
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET
  const redirectUri = `${new URL(c.req.url).origin}/api/auth/oauth/google/callback`

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    })
  })
  
  if (!tokenRes.ok) return c.html('<html><body>Failed to exchange code. <a href="/#login">Go back</a></body></html>', 400)
  const tokenData = await tokenRes.json() as any

  const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` }
  })
  if (!userRes.ok) return c.html('<html><body>Failed to fetch user info. <a href="/#login">Go back</a></body></html>', 400)
  const googleUser = await userRes.json() as any

  const db = await getDb()
  let user = await col(db, 'users').findOne({ email: googleUser.email })
  
  if (!user) {
    const uid = genId()
    const username = googleUser.email.split('@')[0] + Math.floor(Math.random() * 1000)
    user = {
      id: uid,
      email: googleUser.email,
      username,
      display_name: googleUser.name || googleUser.given_name || username,
      created_at: new Date().toISOString()
    }
    await col(db, 'users').insertOne(user)
  }

  await createSession(c, user.id)
  return c.redirect('/#onboarding')
})

r.post('/logout', async (c) => {
  const token = getCookie(c, 'kreeda_session')
  if (token) {
    const db = await getDb()
    await col(db, 'sessions').deleteOne({ token })
  }
  deleteCookie(c, 'kreeda_session', { path: '/' })
  return c.json({ ok: true })
})

r.get('/me', requireAuth, async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  return c.json({ user: c.get('user'), profile })
})

export default r
