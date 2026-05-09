import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { sha256 } from '../lib/crypto'
import { isValidSport, isValidSubSport, SPORTS } from '../lib/sports'
import { inferBodyType, extractExperience, generateProfileSummary } from '../agents'
import { recomputeJourneyScore } from '../lib/badges'
import { getDb, col } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()

r.use('*', requireAuth)

function bmi(h_cm: number, w_kg: number): number {
  if (!h_cm || !w_kg) return 0
  const m = h_cm / 100
  return Math.round((w_kg / (m * m)) * 10) / 10
}

function ageFromDob(dob: string): number {
  const d = new Date(dob)
  if (isNaN(d.getTime())) return 0
  const t = new Date()
  let a = t.getFullYear() - d.getFullYear()
  const m = t.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && t.getDate() < d.getDate())) a--
  return a
}

// Step 1: name + DOB + gender + body metrics
r.post('/personal', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()
  const dob = String(b.dob || '')
  const age = ageFromDob(dob)
  if (age && age > 30) return c.json({ error: 'Kreeda is for users 30 and under.' }, 400)
  const dob_hash = dob ? await sha256(dob) : null
  const height = Number(b.height_cm) || 0
  const weight = Number(b.weight_kg) || 0
  const bmiVal = bmi(height, weight)
  
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { 
      $set: {
        dob_hash, 
        age, 
        gender: b.gender || null,
        height_cm: height, 
        weight_kg: weight, 
        bmi: bmiVal,
        health_issues: b.health_issues || null, 
        body_deformations: b.body_deformations || null, 
        updated_at: new Date().toISOString()
      }
    },
    { upsert: true }
  )
  return c.json({ ok: true, age, bmi: bmiVal })
})

// Step 2: body type quiz -> classify
r.post('/body-type', async (c) => {
  const uid = c.get('userId')!
  const { answers } = await c.req.json<any>()
  let result: any
  try {
    result = await inferBodyType(c.env, answers || {})
  } catch (err) {
    result = { body_type: 'mesomorph', confidence: 0.4, reasoning: 'Fallback classification.' }
  }
  
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { body_type: result.body_type, updated_at: new Date().toISOString() } }
  )
  return c.json({ ok: true, ...result })
})

// Step 3: sport choice
r.post('/sport', async (c) => {
  const uid = c.get('userId')!
  const { sport, sub_sport } = await c.req.json<any>()
  if (!isValidSport(sport)) return c.json({ error: 'invalid sport' }, 400)
  if (sub_sport && !isValidSubSport(sport, sub_sport)) return c.json({ error: 'invalid sub_sport' }, 400)
  
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { sport, sub_sport: sub_sport || null, updated_at: new Date().toISOString() } }
  )
  // initialize per-sport score row
  await recomputeJourneyScore(db, uid, sport)
  return c.json({ ok: true })
})

// Step 4: free-text experience -> structured
r.post('/experience', async (c) => {
  const uid = c.get('userId')!
  const { text } = await c.req.json<any>()
  let ex: any
  try {
    ex = await extractExperience(c.env, String(text || ''))
  } catch (err) {
    ex = {
      experience_summary: String(text || '').slice(0, 200),
      past_records: {},
      injury_history: 'unknown',
      fitness_level: 'beginner'
    }
  }
  
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { 
        experience_summary: ex.experience_summary, 
        past_records: JSON.stringify(ex.past_records || {}), 
        injury_history: ex.injury_history, 
        fitness_level: ex.fitness_level, 
        updated_at: new Date().toISOString() 
      }
    }
  )
  return c.json({ ok: true, ...ex })
})

// Step 5: finalize onboarding -> generate AI summary
r.post('/finalize', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  if (!profile) return c.json({ error: 'no profile' }, 400)
  let summary: any
  try {
    summary = await generateProfileSummary(c.env, profile)
  } catch (err) {
    summary = { summary: 'You are a motivated athlete building consistency with structured training.' }
  }
  
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { ai_profile_summary: summary.summary, onboarding_complete: 1, updated_at: new Date().toISOString() } }
  )
  return c.json({ ok: true, summary: summary.summary })
})

r.post('/long-term-goal', async (c) => {
  const uid = c.get('userId')!
  const { goal } = await c.req.json<any>()
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { long_term_goal: goal, updated_at: new Date().toISOString() } }
  )
  return c.json({ ok: true })
})

r.post('/tutorial-done', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { tutorial_complete: 1 } }
  )
  return c.json({ ok: true })
})

// Phase 2: secondary sport
r.post('/secondary-sport', async (c) => {
  const uid = c.get('userId')!
  const { sport, sub_sport } = await c.req.json<any>()
  if (sport && !isValidSport(sport)) return c.json({ error: 'invalid sport' }, 400)
  if (sport && sub_sport && !isValidSubSport(sport, sub_sport)) return c.json({ error: 'invalid sub_sport' }, 400)
  
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { secondary_sport: sport || null, secondary_sub_sport: sub_sport || null, updated_at: new Date().toISOString() } }
  )
  if (sport) await recomputeJourneyScore(db, uid, sport)
  return c.json({ ok: true })
})

// Phase 2: switch primary sport (preserves history; per-sport score retained)
r.post('/switch-sport', async (c) => {
  const uid = c.get('userId')!
  const { sport, sub_sport } = await c.req.json<any>()
  if (!isValidSport(sport)) return c.json({ error: 'invalid sport' }, 400)
  
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { sport, sub_sport: sub_sport || null, updated_at: new Date().toISOString() } }
  )
  await recomputeJourneyScore(db, uid, sport)
  return c.json({ ok: true })
})

r.get('/me', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  const journey = await col(db, 'journey_score').findOne({ user_id: uid })
  const sportScores = await col(db, 'sport_scores').find({ user_id: uid }).toArray()
  
  return c.json({ user: c.get('user'), profile, journey, sport_scores: sportScores || [], sports_catalog: SPORTS })
})

// Phase 3: opt-in to public profile
r.post('/public-toggle', async (c) => {
  const uid = c.get('userId')!
  const { enabled } = await c.req.json<any>()
  const db = await getDb()
  await col(db, 'profiles').updateOne(
    { user_id: uid },
    { $set: { public_profile: enabled ? 1 : 0, updated_at: new Date().toISOString() } }
  )
  return c.json({ ok: true })
})

export default r
