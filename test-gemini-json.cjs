const fs = require('fs')

function getEnv() {
  const content = fs.readFileSync('.dev.vars', 'utf-8')
  const env = {}
  content.split('\n').forEach(line => {
    const [k, ...v] = line.split('=')
    if (k && v.length) {
      let val = v.join('=').trim()
      if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1)
      env[k.trim()] = val
    }
  })
  return env
}

async function testGeminiJSON(env) {
  const apiKey = env.GEMINI_API_KEY;
  const sys = 'Return JSON {"msg": "hello"}.';
  const turns = [{ role: 'user', content: 'Say hello.' }];
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`
  const body = {
    systemInstruction: sys ? { parts: [{ text: sys }] } : undefined,
    contents: turns.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json'
    }
  }
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  console.log('Gemini JSON:', r.status, await r.text())
}

testGeminiJSON(getEnv());