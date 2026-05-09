// Badge & journey-score logic. All thresholds match the spec.
import { Db } from 'mongodb'
import { col } from './mongo'

export type LevelName = 'Rookie' | 'Amateur' | 'Intermediate' | 'Advanced' | 'Elite'

export function scoreToLevel(score: number): LevelName {
  if (score >= 800) return 'Elite'
  if (score >= 600) return 'Advanced'
  if (score >= 400) return 'Intermediate'
  if (score >= 200) return 'Amateur'
  return 'Rookie'
}

export type BadgeDef = { code: string; title: string; description: string }

export const STREAK_BADGES: Array<{ days: number; def: BadgeDef }> = [
  { days: 3,   def: { code: 'streak_3',   title: '3-Day Streak',   description: 'Trained 3 days in a row.' } },
  { days: 7,   def: { code: 'streak_7',   title: '7-Day Streak',   description: 'A full week of consistency.' } },
  { days: 14,  def: { code: 'streak_14',  title: '14-Day Streak',  description: 'Two weeks strong.' } },
  { days: 30,  def: { code: 'streak_30',  title: '30-Day Streak',  description: 'Habit-level consistency.' } },
  { days: 60,  def: { code: 'streak_60',  title: '60-Day Streak',  description: 'Two months of grit.' } },
  { days: 100, def: { code: 'streak_100', title: '100-Day Streak', description: 'A century of training days.' } }
]

export const MILESTONE_BADGES: BadgeDef[] = [
  { code: 'first_run',     title: 'First Run',          description: 'Logged your first run.' },
  { code: 'first_5k',      title: 'First 5K',           description: 'Covered 5 km in one session.' },
  { code: 'first_10k',     title: 'First 10K',          description: 'Covered 10 km in one session.' },
  { code: 'half_marathon', title: 'Half Marathon',      description: 'Covered 21.0975 km in one session.' },
  { code: 'marathon',      title: 'Marathon',           description: 'Covered 42.195 km in one session.' },
  { code: 'first_steps',   title: 'First Steps',        description: 'Logged your very first activity.' }
]

export const IMPROVEMENT_BADGE: BadgeDef = {
  code: 'pace_plus_10',
  title: 'Pace +10%',
  description: 'Improved average pace by 10% over your previous best.'
}

export async function awardBadge(db: Db, userId: string, def: BadgeDef): Promise<boolean> {
  const result = await col(db, 'badges').updateOne(
    { user_id: userId, code: def.code },
    { 
      $setOnInsert: {
        user_id: userId,
        code: def.code,
        title: def.title,
        description: def.description,
        earned_at: new Date().toISOString()
      }
    },
    { upsert: true }
  )
  return result.upsertedCount > 0
}

export async function evaluateActivityBadges(db: Db, userId: string, activity: { distance_m?: number; type?: string; avg_pace_sec_per_km?: number }) {
  const earned: BadgeDef[] = []
  if (await awardBadge(db, userId, MILESTONE_BADGES.find(b => b.code === 'first_steps')!)) earned.push(MILESTONE_BADGES[5])
  if (activity.type === 'run' || activity.type === 'cycle') {
    if (await awardBadge(db, userId, MILESTONE_BADGES[0])) earned.push(MILESTONE_BADGES[0])
  }
  const km = (activity.distance_m || 0) / 1000
  if (km >= 5    && await awardBadge(db, userId, MILESTONE_BADGES[1])) earned.push(MILESTONE_BADGES[1])
  if (km >= 10   && await awardBadge(db, userId, MILESTONE_BADGES[2])) earned.push(MILESTONE_BADGES[2])
  if (km >= 21.0975 && await awardBadge(db, userId, MILESTONE_BADGES[3])) earned.push(MILESTONE_BADGES[3])
  if (km >= 42.195  && await awardBadge(db, userId, MILESTONE_BADGES[4])) earned.push(MILESTONE_BADGES[4])

  if (activity.avg_pace_sec_per_km && activity.type === 'run') {
    const prevs = await col(db, 'activities').find(
      { user_id: userId, type: 'run', avg_pace_sec_per_km: { $gt: 0 } }
    ).sort({ avg_pace_sec_per_km: 1 }).limit(1).toArray()
    
    if (prevs.length > 0 && prevs[0].avg_pace_sec_per_km) {
      if (activity.avg_pace_sec_per_km <= prevs[0].avg_pace_sec_per_km * 0.9) {
        if (await awardBadge(db, userId, IMPROVEMENT_BADGE)) earned.push(IMPROVEMENT_BADGE)
      }
    }
  }
  return earned
}

export async function evaluateStreakBadges(db: Db, userId: string): Promise<BadgeDef[]> {
  // Count distinct training days ending today.
  const activities = await col(db, 'activities')
    .find({ user_id: userId })
    .sort({ started_at: -1 })
    .toArray()
    
  const uniqueDays = new Set<string>()
  for (const a of activities) {
    if (a.started_at) {
      uniqueDays.add(a.started_at.split('T')[0])
    }
  }
  const days = Array.from(uniqueDays).sort().reverse()
  
  if (days.length === 0) return []
  let streak = 1
  const today = new Date(); today.setUTCHours(0,0,0,0)
  const first = new Date(days[0] + 'T00:00:00Z')
  const dayMs = 86_400_000
  // Streak must touch today or yesterday
  if ((today.getTime() - first.getTime()) > dayMs) return []
  for (let i = 1; i < days.length; i++) {
    const a = new Date(days[i-1] + 'T00:00:00Z').getTime()
    const b = new Date(days[i]   + 'T00:00:00Z').getTime()
    if (a - b === dayMs) streak++; else break
  }
  const earned: BadgeDef[] = []
  for (const s of STREAK_BADGES) {
    if (streak >= s.days && await awardBadge(db, userId, s.def)) earned.push(s.def)
  }
  return earned
}

export async function recomputeJourneyScore(db: Db, userId: string, sport?: string) {
  // 4 components, each capped at 250 -> total 0..1000.
  const match: any = { user_id: userId }
  if (sport) match.sport = sport
  
  const activities = await col(db, 'activities').find(match).toArray()
  const sessions = activities.length
  const km = activities.reduce((sum, a) => sum + ((a.distance_m || 0) / 1000.0), 0)
  // const minutes = activities.reduce((sum, a) => sum + ((a.duration_sec || 0) / 60.0), 0)

  const consistency = Math.min(250, sessions * 8)
  const milestones  = Math.min(250, Math.floor(km / 5) * 25)

  const badgeCount = await col(db, 'badges').countDocuments({ user_id: userId })
  const improvement = Math.min(250, badgeCount * 35)

  const eventsCount = await col(db, 'event_submissions').countDocuments({ user_id: userId })
  const events = Math.min(250, eventsCount * 60)

  const score = Math.max(0, Math.min(1000, consistency + milestones + improvement + events))
  const level = scoreToLevel(score)

  if (sport) {
    await col(db, 'sport_scores').updateOne(
      { user_id: userId, sport },
      { 
        $set: { 
          score, 
          level, 
          consistency, 
          improvement, 
          milestones, 
          events, 
          updated_at: new Date().toISOString() 
        } 
      },
      { upsert: true }
    )
  } else {
    await col(db, 'journey_score').updateOne(
      { user_id: userId },
      { 
        $set: { 
          score, 
          level, 
          consistency, 
          improvement, 
          milestones, 
          events, 
          updated_at: new Date().toISOString() 
        } 
      },
      { upsert: true }
    )
  }
  return { score, level, consistency, improvement, milestones, events }
}
