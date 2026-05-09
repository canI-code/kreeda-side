// Specialized agent functions composed on top of the multi-provider chain.
import { callAgent, type AgentMessage } from './providers'
import type { Bindings } from '../types/bindings'
import { sportGuidance } from '../lib/sports'

function safeJSON<T = any>(s: string, fallback: T): T {
  try {
    // robustly strip ```json ... ``` blocks
    let cleaned = s.replace(/```(?:json)?/gi, '').trim()
    return JSON.parse(cleaned) as T
  } catch (err) {
    console.error('safeJSON parse error:', err, 'Raw string:', s)
    return fallback
  }
}

// ---------- Body type quiz ----------
export async function inferBodyType(env: Bindings, answers: Record<string, string>) {
  const sys: AgentMessage = { role: 'system', content: 'You are a sports physiology assistant. Classify the user as Ectomorph, Mesomorph, or Endomorph from quiz answers. Respond with JSON {body_type, confidence, reasoning}.' }
  const usr: AgentMessage = { role: 'user', content: `Answers: ${JSON.stringify(answers)}. Return body type as lowercase one of: ectomorph, mesomorph, endomorph.` }
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.4, provider: 'groq' })
  return safeJSON(r.text, { body_type: 'mesomorph', confidence: 0.6, reasoning: 'Default classification.' })
}

// ---------- Free-text experience extractor ----------
export async function extractExperience(env: Bindings, freeText: string) {
  const sys: AgentMessage = { role: 'system', content: 'Extract structured running/sport experience from the user\'s free text. Return JSON {"experience_summary": "...", "past_records": {}, "injury_history": "...", "fitness_level": "..."}.' }
  const usr: AgentMessage = { role: 'user', content: freeText }
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.3, provider: 'groq' })
  return safeJSON(r.text, { experience_summary: freeText.slice(0, 200), past_records: {}, injury_history: 'unknown', fitness_level: 'beginner' })
}

// ---------- AI profile summary ----------
export async function generateProfileSummary(env: Bindings, profile: any) {
  const sys: AgentMessage = { role: 'system', content: 'Write a concise 2-3 sentence athlete profile summary in second person ("you"). Encouraging, factual, no emojis.' }
  const usr: AgentMessage = { role: 'user', content: `Profile: ${JSON.stringify(profile)}. Return JSON {"summary": "..."}.` }
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.6, provider: 'groq' })
  return safeJSON(r.text, { summary: 'You are a recreational athlete building toward a structured goal. Consistency and recovery will move you forward.' })
}

// ---------- Training plan ----------
export async function generateTrainingPlan(env: Bindings, ctx: { profile: any; goal?: any; sport: string; sub_sport?: string; days?: number; activities?: any[]; history?: any[] }) {
  const sys: AgentMessage = { role: 'system', content: `Generate a highly structured, progressive training plan for exactly the NEXT 3 DAYS as JSON. ${sportGuidance(ctx.sport)} Provide specific metrics. EVERY day must have a "description" string that is highly detailed. Return JSON exactly matching this structure: {"summary": "...", "days":[{"day": 1, "rest": false, "type": "run|strength|skill|recovery", "description": "DETAILED text...", "structured_details": {"distance_km": 5, "pace": "5:30 min/km", "duration_mins": 30, "exercises": [{"name": "Squat", "sets": 3, "reps": "10", "rest": "60s"}]} }]}. Note: increment the "day" number starting from where the user left off.` }
  const usr: AgentMessage = { role: 'user', content: `Profile: ${JSON.stringify(ctx.profile)}. Goal: ${JSON.stringify(ctx.goal || {})}. Sport: ${ctx.sport}/${ctx.sub_sport || ''}. Past adherence history: ${JSON.stringify(ctx.history || [])}. Recent Activities: ${JSON.stringify(ctx.activities || [])}. Ensure the plan is highly detailed for the next 3 days.` }
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.5, maxTokens: 2048 })
  return safeJSON(r.text, { summary: 'Base plan', days: [] })
}

// ---------- Event Scraper ----------
export async function scrapeUpcomingEvents(env: Bindings, sport: string) {
  const sys: AgentMessage = { role: 'system', content: `You are an AI sports event researcher. Use Google Search to find REAL upcoming sports events in India for the sport: ${sport}. Focus on the next 12 months.
  STRICTLY follow this JSON structure and use EXACTLY these keys:
  {"events": [{"title": "Event Name", "description": "Short summary", "sport": "${sport}", "sub_sport": "Category (e.g. marathon)", "event_date": "YYYY-MM-DD", "city": "City Name", "state": "State Name", "registration_url": "Official URL"}]}
  
  MANDATORY: 
  1. "event_date" must be in YYYY-MM-DD format. If only month/day is known, assume year 2026.
  2. If a field is missing, use null. 
  3. No preamble, just the JSON block.` }
  const usr: AgentMessage = { role: 'user', content: `Find 5-10 upcoming ${sport} events in India for the next 12 months. Return JSON.` }
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.3, maxTokens: 2048, provider: 'gemini', useGoogleSearch: true })
  const result = safeJSON(r.text, { events: [] })
  return Array.isArray(result?.events) ? result.events : []
}
// ---------- Diet plan ----------
export async function generateDietPlan(env: Bindings, profile: any) {
  const sys: AgentMessage = { role: 'system', content: 'Create an Indian-friendly daily diet plan as JSON. Respect any health issues. Return JSON {"daily_kcal": 2000, "macros":{"protein_g": 100, "carbs_g": 200, "fat_g": 60, "water_l": 3}, "notes": "...", "meals":{"breakfast": [], "lunch": [], "pre_training_snack": [], "dinner": []}}.' }
  const usr: AgentMessage = { role: 'user', content: `Profile: ${JSON.stringify(profile)}. Diet plan in JSON.` }
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.5, provider: 'groq' })
  return safeJSON(r.text, { daily_kcal: 2200, macros: { protein_g: 110, carbs_g: 280, fat_g: 65, water_l: 3 }, notes: 'Default plan', meals: {} })
}

// ---------- Feed agent ----------
export async function generateFeedTip(env: Bindings, profile: any) {
  const sys: AgentMessage = { role: 'system', content: 'Generate one concise daily training tip as JSON {"items":[{"kind": "tip", "sport": "...", "title": "...", "body": "...", "tag": "AI"}]}. Tone: energetic, factual.' }
  const usr: AgentMessage = { role: 'user', content: `Profile: ${JSON.stringify(profile)}. Sport: ${profile?.sport || 'athletics'}. Generate 1 feed tip item.` }
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.7, provider: 'groq' })
  const j = safeJSON<{ items: any[] }>(r.text, { items: [] })
  return Array.isArray(j.items) ? j.items : []
}

// ---------- Coach chat ----------
export async function coachReply(env: Bindings, ctx: { profile: any; recent: any[]; question: string; history: AgentMessage[] }) {
  const unsafe = /\b(starve|skip food|not eat|no eating|train.*injured|train.*through pain|10 ?k.*in.* (1|2|3|4|5|6|7|8|9|10) days|marathon.*in.*(week|days)|steroid|sarms|epo|painkiller.*to train)\b/i
  if (unsafe.test(ctx.question)) {
    return { text: 'I can\'t recommend that — it\'s likely to cause injury or harm. Let\'s pick a safer path: tell me your real timeline and I\'ll rebuild your plan with progressive load, fuelling, and rest.', refused: true, provider: 'safety' }
  }
  const sys: AgentMessage = { role: 'system', content: `You are Kreeda's AI coach for an Indian athlete. Be warm, specific, and safe. Refuse unsafe asks. Use the user's profile and recent activities.` }
  const ctxMsg: AgentMessage = { role: 'system', content: `User profile: ${JSON.stringify(ctx.profile)}. Recent activities (last 5): ${JSON.stringify(ctx.recent)}.` }
  const messages: AgentMessage[] = [sys, ctxMsg, ...ctx.history.slice(-8), { role: 'user', content: ctx.question }]
  
  // Use Groq specifically for AI Coach Chat
  const r = await callAgent(env, messages, { temperature: 0.7, maxTokens: 800, provider: 'groq' })
  return { text: r.text, refused: false, provider: r.provider }
}

// ---------- News summarizer & fetcher (Gemini) ----------
export async function summarizeNews(env: Bindings, title: string, body: string) {
  const sys: AgentMessage = { role: 'system', content: 'Summarize the news article in 2 short sentences for an Indian sports fan. Return JSON {"summary": "..."}.' }
  const usr: AgentMessage = { role: 'user', content: `Title: ${title}\n\nBody: ${body}` }
  
  // Gemini for news
  const r = await callAgent(env, [sys, usr], { json: true, temperature: 0.4, provider: 'gemini' })
  return safeJSON<{ summary: string }>(r.text, { summary: title }).summary
}
