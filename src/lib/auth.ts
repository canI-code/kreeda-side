import type { Context, Next } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Bindings, Variables } from '../types/bindings'
import { getDb, col } from './mongo'

export async function requireAuth(c: Context<{ Bindings: Bindings; Variables: Variables }>, next: Next) {
  const token = getCookie(c, 'kreeda_session')
  if (!token) return c.json({ error: 'unauthorized' }, 401)
  
  const db = await getDb()
  const session = await col(db, 'sessions').findOne({ 
    token, 
    expires_at: { $gt: new Date().toISOString() } 
  })
  if (!session) return c.json({ error: 'unauthorized' }, 401)
  
  const user = await col(db, 'users').findOne({ id: session.user_id })
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  c.set('userId', session.user_id)
  c.set('user', { id: user.id, username: user.username, display_name: user.display_name })
  await next()
}

export async function optionalAuth(c: Context<{ Bindings: Bindings; Variables: Variables }>, next: Next) {
  const token = getCookie(c, 'kreeda_session')
  if (token) {
    const db = await getDb()
    const session = await col(db, 'sessions').findOne({ 
      token, 
      expires_at: { $gt: new Date().toISOString() } 
    })
    
    if (session) {
      const user = await col(db, 'users').findOne({ id: session.user_id })
      if (user) {
        c.set('userId', session.user_id)
        c.set('user', { id: user.id, username: user.username, display_name: user.display_name })
      }
    }
  }
  await next()
}
