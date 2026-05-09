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

async function testGroq(env) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: 'Say hello in JSON {"msg":"hello"}' }],
      response_format: { type: 'json_object' }
    })
  })
  console.log('Groq:', res.status, await res.text())
}

async function testNvidia(env) {
  const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.NVIDIA_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'meta/llama-3.1-70b-instruct',
      messages: [{ role: 'user', content: 'Say hello in JSON {"msg":"hello"}' }],
      response_format: { type: 'json_object' }
    })
  })
  console.log('Nvidia:', res.status, await res.text())
}

const env = getEnv()
testGroq(env)
testNvidia(env)
