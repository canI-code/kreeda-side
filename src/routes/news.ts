import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth, optionalAuth } from '../lib/auth'
import { summarizeNews } from '../agents'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()

// Public list (with optional auth for bookmarks lookup)
r.get('/', optionalAuth, async (c) => {
  const limit = Math.min(40, Number(c.req.query('limit')) || 15)
  const offset = Number(c.req.query('offset')) || 0
  const sport = c.req.query('sport')
  
  const db = await getDb()
  const filter: any = {}
  if (sport) {
    filter.sport_tags = { $regex: sport, $options: 'i' }
  }
  
  const rows = await col(db, 'news_items')
    .find(filter)
    .project({ body_html: 0 })
    .sort({ published_at: -1 })
    .skip(offset)
    .limit(limit)
    .toArray()
  
  const mapped = rows.map(r => ({ ...r, id: r._id }))
  return c.json({ items: mapped })
})

r.get('/:id', optionalAuth, async (c) => {
  const id = c.req.param('id')
  const db = await getDb()
  const item = await col(db, 'news_items').findOne({ _id: new ObjectId(id) })
  if (!item) return c.json({ error: 'not found' }, 404)
  return c.json({ item: { ...item, id: item._id } })
})

// AI summary on-demand for any news item
r.post('/:id/summarize', requireAuth, async (c) => {
  const id = c.req.param('id')
  const db = await getDb()
  const item = await col(db, 'news_items').findOne({ _id: new ObjectId(id) })
  if (!item) return c.json({ error: 'not found' }, 404)
  
  const summary = await summarizeNews(c.env, item.title, item.body_html || item.summary || '')
  await col(db, 'news_items').updateOne(
    { _id: new ObjectId(id) },
    { $set: { summary, is_ai_generated: 1 } }
  )
  return c.json({ ok: true, summary })
})

r.post('/:id/bookmark', requireAuth, async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  await col(db, 'bookmarks').updateOne(
    { user_id: uid, news_item_id: new ObjectId(id) },
    { $setOnInsert: { user_id: uid, news_item_id: new ObjectId(id), created_at: new Date().toISOString() } },
    { upsert: true }
  )
  return c.json({ ok: true })
})

r.delete('/:id/bookmark', requireAuth, async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  await col(db, 'bookmarks').deleteOne({ user_id: uid, news_item_id: new ObjectId(id) })
  return c.json({ ok: true })
})

r.get('/me/bookmarks', requireAuth, async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const bookmarks = await col(db, 'bookmarks').find({ user_id: uid }).sort({ created_at: -1 }).toArray()
  const ids = bookmarks.map(b => b.news_item_id)
  
  const newsItems = await col(db, 'news_items').find({ _id: { $in: ids } }).toArray()
  // Map back to preserve sorted order
  const mapped = bookmarks.map(b => {
    const item = newsItems.find(n => n._id.equals(b.news_item_id))
    return item ? { ...item, id: item._id } : null
  }).filter(Boolean)
  
  return c.json({ items: mapped })
})

// On-demand RSS refresh (best-effort; falls back to existing rows on failure)
r.post('/refresh', requireAuth, async (c) => {
  const sources = [
    { name: 'The Hindu Sports', url: 'https://www.thehindu.com/sport/feeder/default.rss' },
    { name: 'ESPN India',       url: 'https://www.espn.com/espn/rss/news' },
    { name: 'Olympics.com',     url: 'https://olympics.com/en/news/rss.xml' }
  ]
  let inserted = 0
  const db = await getDb()
  
  for (const s of sources) {
    try {
      const r2 = await fetch(s.url, { headers: { 'User-Agent': 'KreedaBot/1.0' } })
      if (!r2.ok) continue
      const xml = await r2.text()
      // very small RSS parser — extracts <item><title>...<link>...<description>...
      const items = xml.match(/<item[\s\S]*?<\/item>/gi)?.slice(0, 5) || []
      for (const it of items) {
        const title = (it.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim()
        const link  = (it.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim()
        const desc  = (it.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim().slice(0, 400)
        if (!title) continue
        const tags = /india/i.test(title + ' ' + desc) ? 'india,general' : 'general'
        
        const result = await col(db, 'news_items').updateOne(
          { source_url: link },
          { 
            $setOnInsert: {
              title: title.slice(0, 200),
              summary: desc,
              source: s.name,
              source_url: link,
              sport_tags: tags,
              published_at: new Date().toISOString()
            }
          },
          { upsert: true }
        )
        if (result.upsertedCount > 0) inserted++
      }
    } catch {}
  }
  return c.json({ ok: true, inserted })
})

export default r
