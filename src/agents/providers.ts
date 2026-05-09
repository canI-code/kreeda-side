// Multi-agent AI providers with graceful fallback chain.
// Order: Gemini -> Groq -> NVIDIA NIM -> OpenRouter -> deterministic mock.
// All real-key usage is opt-in: if a key is absent, we silently skip that provider.

import type { Bindings } from '../types/bindings'

export type AgentMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export type AgentCallOpts = {
  json?: boolean       // ask provider for JSON-only output
  temperature?: number
  maxTokens?: number
  model?: string       // optional model override
  provider?: 'gemini' | 'groq' | 'nvidia' | 'openrouter' // force specific provider
  useGoogleSearch?: boolean // enable Gemini grounding
}

export type AgentResult = { text: string; provider: string; mocked: boolean }

// ---------- Public API ----------
export async function callAgent(env: Bindings, messages: AgentMessage[], opts: AgentCallOpts = {}): Promise<AgentResult> {
  const defaultOrder = (env.AI_PROVIDER_ORDER || 'gemini,groq,nvidia,openrouter').split(',').map(s => s.trim())
  const order = opts.provider ? [opts.provider] : defaultOrder
  
  for (const provider of order) {
    try {
      if (provider === 'gemini' && env.GEMINI_API_KEY) {
        const t = await callGemini(env.GEMINI_API_KEY, messages, opts); if (t) return { text: t, provider, mocked: false }
      } else if (provider === 'groq' && env.GROQ_API_KEY) {
        const t = await callOpenAICompat('https://api.groq.com/openai/v1/chat/completions', env.GROQ_API_KEY, opts.model || 'llama-3.3-70b-versatile', messages, opts); if (t) return { text: t, provider, mocked: false }
      } else if (provider === 'nvidia' && env.NVIDIA_API_KEY) {
        const t = await callOpenAICompat('https://integrate.api.nvidia.com/v1/chat/completions', env.NVIDIA_API_KEY, opts.model || 'meta/llama-3.1-70b-instruct', messages, opts); if (t) return { text: t, provider, mocked: false }
      } else if (provider === 'openrouter' && env.OPENROUTER_API_KEY) {
        const t = await callOpenAICompat('https://openrouter.ai/api/v1/chat/completions', env.OPENROUTER_API_KEY, opts.model || 'meta-llama/llama-3.3-70b-instruct:free', messages, opts); if (t) return { text: t, provider, mocked: false }
      }
    } catch (e) {
      // silently fall through to next provider
      console.warn(`[agent:${provider}]`, (e as Error).message)
    }
  }
  throw new Error('All AI providers failed or API keys are missing. Did you restart the server after adding .dev.vars?')
}

// ---------- Helpers ----------
async function callGemini(apiKey: string, messages: AgentMessage[], opts: AgentCallOpts): Promise<string> {
  const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n')
  const turns = messages.filter(m => m.role !== 'system')
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`
  const body: any = {
    systemInstruction: sys ? { parts: [{ text: sys }] } : undefined,
    contents: turns.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: {
      temperature: opts.temperature ?? 0.7,
      maxOutputTokens: opts.maxTokens ?? 1024,
      responseMimeType: opts.useGoogleSearch ? 'text/plain' : (opts.json ? 'application/json' : 'text/plain')
    }
  }
  if (opts.useGoogleSearch) {
    body.tools = [{ googleSearch: {} }]
  }
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`gemini ${r.status}`)
  const j: any = await r.json()
  return j?.candidates?.[0]?.content?.parts?.[0]?.text || ''
}

async function callOpenAICompat(url: string, apiKey: string, model: string, messages: AgentMessage[], opts: AgentCallOpts): Promise<string> {
  const body: any = {
    model,
    messages,
    temperature: opts.temperature ?? 0.7,
    max_tokens: opts.maxTokens ?? 1024
  }
  if (opts.json) body.response_format = { type: 'json_object' }
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!r.ok) throw new Error(`openai-compat ${r.status}`)
  const j: any = await r.json()
  return j?.choices?.[0]?.message?.content || ''
}
