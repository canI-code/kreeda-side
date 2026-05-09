import { Hono } from 'hono'
import type { Bindings, Variables } from '../types/bindings'
import { requireAuth } from '../lib/auth'
import { generateTrainingPlan, generateDietPlan } from '../agents'
import { getDb, col, ObjectId } from '../lib/mongo'

const r = new Hono<{ Bindings: Bindings; Variables: Variables }>()
r.use('*', requireAuth)

r.post('/generate', async (c) => {
  try {
    const uid = c.get('userId')!
    const body = await c.req.json<any>().catch(() => ({}))
    const { goal_id } = body
    console.log('[plan:generate] start', { uid, goal_id })
    
    const db = await getDb()
    const profile = await col(db, 'profiles').findOne({ user_id: uid })
    if (!profile) return c.json({ error: 'profile required' }, 400)
    
    let goal = null
    if (goal_id) {
      try {
        goal = await col(db, 'goals').findOne({ _id: new ObjectId(goal_id), user_id: uid })
        console.log('[plan:generate] goal found', goal?.title)
      } catch (e) {
        console.warn('[plan:generate] invalid goal_id', goal_id)
      }
    }
    
    const activities = await col(db, 'activities').find({ user_id: uid, sport: profile.sport }).sort({ started_at: -1 }).limit(10).toArray()
    
    // Find active plan for this goal to extend it
    const activePlan = await col(db, 'training_plans').findOne({ 
      user_id: uid, 
      goal_id: goal_id ? new ObjectId(goal_id) : null,
      active: 1
    })
    console.log('[plan:generate] activePlan found', !!activePlan)

    let history: any[] = []
    let dayOffset = 0
    if (activePlan) {
      history = await col(db, 'plan_adherence').find({ plan_id: activePlan._id, status: 'completed' }).sort({ scheduled_date: 1 }).toArray()
      
      // Clear pending future days from adherence to override them with the new plan
      await col(db, 'plan_adherence').deleteMany({ plan_id: activePlan._id, status: 'pending' })
      const remainingAdherence = await col(db, 'plan_adherence').find({ plan_id: activePlan._id }).sort({ scheduled_date: 1 }).toArray()
      dayOffset = remainingAdherence.length
    }
    
    console.log('[plan:generate] calling generateTrainingPlan')
    const newPlanPart = await generateTrainingPlan(c.env, { profile, goal, sport: profile.sport, sub_sport: profile.sub_sport, activities, history })
    console.log('[plan:generate] newPlanPart generated', newPlanPart?.days?.length, 'days')
    const newDays = newPlanPart.days || []
    
    let planId
    let fullPlanObj
    
    if (activePlan) {
      const existingParsed = JSON.parse(activePlan.plan_json)
      existingParsed.summary = newPlanPart.summary || existingParsed.summary
      if (!existingParsed.days) existingParsed.days = []
      
      // Remove old pending days from JSON if they were appended previously
      existingParsed.days = existingParsed.days.slice(0, dayOffset)
      existingParsed.days.push(...newDays)
      
      fullPlanObj = existingParsed
      planId = activePlan._id
      
      await col(db, 'training_plans').updateOne(
        { _id: planId },
        { $set: { plan_json: JSON.stringify(existingParsed), updated_at: new Date().toISOString() } }
      )
    } else {
      fullPlanObj = newPlanPart
      const ins = await col(db, 'training_plans').insertOne({
        user_id: uid,
        goal_id: goal_id ? new ObjectId(goal_id) : null,
        sport: profile.sport,
        plan_json: JSON.stringify(fullPlanObj),
        active: 1,
        created_at: new Date().toISOString()
      })
      planId = ins.insertedId
    }

    // Seed adherence rows for the new days
    const today = new Date()
    today.setHours(0,0,0,0) // Normalize to start of today
    
    const adherenceDocs = []
    for (let i = 0; i < newDays.length; i++) {
      const d = newDays[i]
      const dt = new Date(today.getTime() + i * 86_400_000)
      const dateStr = dt.toISOString().slice(0, 10)
      
      d.day = dayOffset + i + 1

      adherenceDocs.push({
        user_id: uid,
        plan_id: planId,
        scheduled_date: dateStr,
        scheduled_session: JSON.stringify(d),
        status: 'pending',
        created_at: new Date().toISOString()
      })
    }
    
    if (adherenceDocs.length > 0) {
      await col(db, 'plan_adherence').insertMany(adherenceDocs)
    }
    
    console.log('[plan:generate] success', planId)
    return c.json({ ok: true, plan_id: planId, plan: fullPlanObj })
  } catch (e) {
    console.error('Plan Generation Error:', e)
    return c.json({ error: 'failed to generate plan', message: (e as Error).message }, 500)
  }
})

r.get('/active', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const p = await col(db, 'training_plans').findOne({ user_id: uid, active: 1 }, { sort: { _id: -1 } })
  if (!p) return c.json({ plan: null })
  
  const adherence = await col(db, 'plan_adherence').find({ plan_id: p._id }).sort({ scheduled_date: 1 }).toArray()
  return c.json({ plan: { ...p, id: p._id, plan_json: JSON.parse(p.plan_json) }, adherence: adherence || [] })
})

r.post('/adherence/:id', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const { status, activity_id, actual_performance, fatigue, notes } = await c.req.json<any>()
  
  const db = await getDb()
  await col(db, 'plan_adherence').updateOne(
    { _id: new ObjectId(id), user_id: uid },
    { $set: { 
        status: status || 'pending', 
        activity_id: activity_id || null, 
        actual_performance: actual_performance || null,
        fatigue: fatigue || null,
        notes: notes || null,
        updated_at: new Date().toISOString() 
      } 
    }
  )
  await col(db, 'behavior_log').insertOne({
    user_id: uid,
    event: 'adherence_update',
    meta_json: JSON.stringify({ id, status, fatigue }),
    created_at: new Date().toISOString()
  })
  return c.json({ ok: true })
})

// Goals
r.get('/goals', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const rows = await col(db, 'goals').find({ user_id: uid }).sort({ created_at: -1 }).toArray()
  return c.json({ goals: rows || [] })
})

r.post('/goals', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()
  
  const db = await getDb()
  const ins = await col(db, 'goals').insertOne({
    user_id: uid,
    title: b.title || 'Goal',
    event_id: b.event_id ? new ObjectId(b.event_id) : null,
    target_date: b.target_date || null,
    target_metric: b.target_metric || null,
    sport: b.sport || null,
    created_at: new Date().toISOString()
  })
  return c.json({ ok: true, goal_id: ins.insertedId })
})

r.get('/dashboard', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  
  // Get all plans (active and inactive/quitted)
  const allPlans = await col(db, 'training_plans').find({ user_id: uid }).sort({ _id: -1 }).toArray()
  
  const goalsWithPlans = []
  let totalWorkoutsPerWeek = 0
  let activePlanCount = 0
  
  for (const plan of allPlans) {
    let goalObj = null
    if (plan.goal_id) {
      goalObj = await col(db, 'goals').findOne({ _id: plan.goal_id })
    }
    
    const parsedPlan = JSON.parse(plan.plan_json)
    const weeks = parsedPlan.weeks || []
    
    if (plan.active === 1) {
      activePlanCount++
      if (weeks.length > 0) {
        totalWorkoutsPerWeek += weeks[0].days?.length || 0
      }
    }
    
    // Calculate progress
    const totalPlanned = await col(db, 'plan_adherence').countDocuments({ plan_id: plan._id })
    const completed = await col(db, 'plan_adherence').countDocuments({ plan_id: plan._id, status: 'completed' })
    const progress_pct = totalPlanned > 0 ? Math.round((completed / totalPlanned) * 100) : 0
    
    goalsWithPlans.push({
      plan_id: plan._id,
      goal: goalObj || { title: 'General Plan', target_date: null },
      plan_summary: parsedPlan.summary || 'Training Plan',
      progress_pct,
      total_sessions: totalPlanned,
      completed_sessions: completed,
      status: plan.status || (plan.active === 1 ? 'active' : 'inactive'),
      is_long_term: plan.goal_id === null // General plans acts as long-term by default
    })
  }
  
  let ai_warning = null
  if (activePlanCount > 2 || totalWorkoutsPerWeek > 7) {
    ai_warning = `Warning: You have ${activePlanCount} active plans totaling ${totalWorkoutsPerWeek} sessions per week. This high volume may lead to overtraining and negatively impact your long-term goal (${profile?.long_term_goal || 'overall fitness'}). Consider focusing on 1-2 primary goals.`
  }
  
  return c.json({
    long_term_goal: profile?.long_term_goal || '',
    goals: goalsWithPlans,
    ai_warning
  })
})

r.get('/:id', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  const p = await col(db, 'training_plans').findOne({ _id: new ObjectId(id), user_id: uid })
  if (!p) return c.json({ error: 'not found' }, 404)
  
  const adherence = await col(db, 'plan_adherence').find({ plan_id: p._id }).sort({ scheduled_date: 1 }).toArray()
  return c.json({ plan: { ...p, id: p._id, plan_json: JSON.parse(p.plan_json) }, adherence: adherence || [] })
})

r.post('/:id/quit', async (c) => {
  const uid = c.get('userId')!
  const id = c.req.param('id')
  const db = await getDb()
  
  await col(db, 'training_plans').updateOne(
    { _id: new ObjectId(id), user_id: uid },
    { $set: { active: 0, status: 'quitted', updated_at: new Date().toISOString() } }
  )
  return c.json({ ok: true })
})

// Diet plan
r.post('/diet/generate', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const profile = await col(db, 'profiles').findOne({ user_id: uid })
  const diet = await generateDietPlan(c.env, profile)
  
  await col(db, 'diet_plans').updateMany({ user_id: uid }, { $set: { active: 0 } })
  await col(db, 'diet_plans').insertOne({
    user_id: uid,
    plan_json: JSON.stringify(diet),
    active: 1,
    created_at: new Date().toISOString()
  })
  return c.json({ ok: true, diet })
})

r.get('/diet/active', async (c) => {
  const uid = c.get('userId')!
  const db = await getDb()
  const p = await col(db, 'diet_plans').findOne({ user_id: uid, active: 1 }, { sort: { _id: -1 } })
  if (!p) return c.json({ diet: null })
  return c.json({ diet: JSON.parse(p.plan_json) })
})

r.post('/diet/log', async (c) => {
  const uid = c.get('userId')!
  const b = await c.req.json<any>()
  const date = b.date || new Date().toISOString().slice(0, 10)
  
  const db = await getDb()
  await col(db, 'diet_logs').insertOne({
    user_id: uid,
    log_date: date,
    water_ml: b.water_ml || 0,
    meals_json: JSON.stringify(b.meals || []),
    adherence_pct: b.adherence_pct || 0,
    notes: b.notes || null,
    created_at: new Date().toISOString()
  })
  return c.json({ ok: true })
})

r.get('/diet/today', async (c) => {
  const uid = c.get('userId')!
  const date = new Date().toISOString().slice(0, 10)
  const db = await getDb()
  const log = await col(db, 'diet_logs').findOne({ user_id: uid, log_date: date }, { sort: { _id: -1 } })
  return c.json({ log })
})

export default r
