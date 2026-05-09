import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { cors } from 'hono/cors'
import { renderer } from './renderer'
import type { Bindings, Variables } from './types/bindings'
import { Landing } from './ui/landing'
import { AppShell } from './ui/shell'

import { requireAuth, optionalAuth } from './lib/auth'
import auth from './routes/auth'
import profile from './routes/profile'
import plan from './routes/plan'
import activities from './routes/activities'
import badges from './routes/badges'
import feed from './routes/feed'
import news from './routes/news'
import events from './routes/events'
import coach from './routes/coach'
import pose from './routes/pose'
import reports from './routes/reports'
import leaderboards from './routes/leaderboards'
import buddies from './routes/buddies'
import challenges from './routes/challenges'
import coaches from './routes/coaches'
import notifications from './routes/notifications'
import publicProfile from './routes/public_profile'
import admin from './routes/admin'

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>()

app.use('*', logger())
app.use('/api/*', cors())
app.use(renderer)

// Strip trailing slash on /api/* so /api/events/ behaves like /api/events.
app.use('/api/*', async (c, next) => {
  const url = new URL(c.req.url)
  if (url.pathname.length > 5 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.replace(/\/+$/, '')
    return c.redirect(url.pathname + url.search, 308)
  }
  await next()
})

// Health & status
app.get('/api/health', c => c.json({ ok: true, ts: Date.now() }))
app.get('/api/status', c => c.json({ name: 'Kreeda', version: '1.0.0', phases: ['phase1', 'phase2', 'phase3'] }))

// Favicons — served directly from /static/logo.svg
app.get('/favicon.svg', c => c.redirect('/static/logo.svg', 301))
app.get('/favicon.ico', c => c.redirect('/static/logo.svg', 301))

// Mount API routes
app.route('/api/auth', auth)
app.route('/api/profile', profile)
app.route('/api/plan', plan)
app.route('/api/activities', activities)
app.route('/api/badges', badges)
app.route('/api/feed', feed)
app.route('/api/news', news)
app.route('/api/events', events)
app.route('/api/coach', coach)
app.route('/api/pose', pose)
app.route('/api/reports', reports)
app.route('/api/leaderboards', leaderboards)
app.route('/api/buddies', buddies)
app.route('/api/challenges', challenges)
app.route('/api/coaches', coaches)
app.route('/api/admin', admin)
app.route('/api/notifications', notifications)
app.route('/api/u', publicProfile)

// Catalog
app.get('/api/catalog/sports', async (c) => {
  const { SPORTS } = await import('./lib/sports')
  return c.json({ sports: SPORTS })
})

// Public athlete profile page (server-rendered shell, populated client-side)
app.get('/u/:username', (c) => c.render(<AppShell />, { title: `@${c.req.param('username')} on Kreeda` }))

// SPA shell at /app
app.get('/app', c => c.render(<AppShell />, { title: 'Kreeda' }))
app.get('/app/*', c => c.render(<AppShell />, { title: 'Kreeda' }))

// Landing
app.get('/', optionalAuth, c => {
  const user = c.get('user')
  return c.render(<Landing user={user} />, { title: 'Kreeda — AI sports coach for India' })
})

app.notFound(c => c.json({ error: 'not found', path: c.req.path }, 404))
app.onError((e, c) => { console.error(e); return c.json({ error: 'server error', message: (e as Error).message }, 500) })

export default app
