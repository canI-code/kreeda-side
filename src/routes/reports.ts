import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

// Weekly/monthly rollups (calculated on the fly via DB)
r.get('/summary', async (c) => {
  const uid = c.get('userId')!
  const period = c.req.query('period') || 'week' // week, month
  
  const days = period === 'year' ? 365 : (period === 'month' ? 30 : 7)
  const fromDate = new Date(Date.now() - days * 86_400_000).toISOString()
  
  const db = await getDb()
  const activities = await col(db, 'activities').find({
    user_id: uid,
    started_at: { $gte: fromDate }
  }).toArray()
  
  const agg = {
    sessions: activities.length,
    minutes: Math.round(activities.reduce((sum, a) => sum + (a.duration_sec || 0), 0) / 60),
    distance_km: Math.round((activities.reduce((sum, a) => sum + (a.distance_m || 0), 0) / 1000) * 10) / 10,
    calories: activities.reduce((sum, a) => sum + (a.calories || 0), 0),
    avg_pace_sec_per_km: activities.length > 0 ? Math.round(activities.reduce((sum, a) => sum + (a.avg_pace_sec_per_km || 0), 0) / activities.length) : 0,
    by_sport: [] as { sport: string; km: number; minutes: number }[]
  }
  
  const sportMap: Record<string, { km: number; minutes: number }> = {}
  for (const a of activities) {
    if (a.sport) {
      if (!sportMap[a.sport]) sportMap[a.sport] = { km: 0, minutes: 0 }
      sportMap[a.sport].km += (a.distance_m || 0) / 1000
      sportMap[a.sport].minutes += (a.duration_sec || 0) / 60
    }
  }
  agg.by_sport = Object.entries(sportMap).map(([sport, val]) => ({ sport, km: Math.round(val.km * 10) / 10, minutes: Math.round(val.minutes) }))

  // adherence
  const totalPlanned = await col(db, 'plan_adherence').countDocuments({
    user_id: uid,
    scheduled_date: { $gte: fromDate.split('T')[0] }
  })
  const completed = await col(db, 'plan_adherence').countDocuments({
    user_id: uid,
    status: 'completed',
    scheduled_date: { $gte: fromDate.split('T')[0] }
  })
  const adherence_pct = totalPlanned ? Math.round((completed / totalPlanned) * 100) : 0

  return c.json({
    period,
    ...agg,
    adherence_pct,
    suggestion: activities.length === 0 ? "Log your first activity to get personalized suggestions!" : "Great consistency! Keep following your heart rate zones to improve endurance."
  })
})

export default r
