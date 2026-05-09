const puppeteer = require('puppeteer');
const fs = require('fs');
const { MongoClient } = require('mongodb');

// Helper to get env
function getEnv() {
  const content = fs.readFileSync('.dev.vars', 'utf-8');
  const env = {};
  content.split('\n').forEach(line => {
    const [k, ...v] = line.split('=');
    if (k && v.length) {
      let val = v.join('=').trim();
      if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
      env[k.trim()] = val;
    }
  });
  return env;
}

// Call AI to parse events
async function parseEventsWithAI(env, text) {
  const apiKey = env.GROQ_API_KEY || env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('No AI API key found');

  const content = `Extract upcoming sports events from the following text (scraped from a website).
Only include upcoming events. 
Return as a JSON array of objects with the exact structure:
{
  "events": [
    {
      "title": "Event Name",
      "overview": "Short description of the event.",
      "registration_deadline": "YYYY-MM-DD",
      "price": "Price info if available",
      "event_date": "YYYY-MM-DD",
      "location": "Location info",
      "sport": "running|cycling|swimming|other"
    }
  ]
}
If registration_deadline or other fields are missing, make a best logical guess or leave null.
Format as JSON object with an 'events' array.

Text:
${text.slice(0, 15000)}
`;

  // We will use Groq
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' }
    })
  });

  const raw = await res.json();
  const resText = raw?.choices?.[0]?.message?.content || '{}';
  return JSON.parse(resText);
}

async function runScraper() {
  console.log('Starting Puppeteer...');
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  
  // Let's scrape townscript for sports/running events
  await page.goto('https://indiarunning.com/', { waitUntil: 'networkidle2' });
  
  // Extract visible text
  const rawText = await page.evaluate(() => document.body.innerText);
  console.log('Scraped text length:', rawText.length);
  
  await browser.close();

  const env = getEnv();
  console.log('Parsing events via AI...');
  let parsed;
  try {
    parsed = await parseEventsWithAI(env, rawText);
  } catch (e) {
    console.error('Failed AI parse:', e);
    // fallback if AI parsing fails, insert some dummy to test UI
    parsed = { events: [{ title: 'AI Scraping Error', overview: 'Fallback event', event_date: '2026-06-01', location: 'India', sport: 'running' }] };
  }

  const events = parsed.events || [];
  console.log(`AI extracted ${events.length} events.`);

  if (events.length > 0) {
    const uri = env.MONGO_URI || "mongodb+srv://athleteQ:6COjlf0VdeSIwNdt@athlete.0tra98s.mongodb.net/?appName=athlete";
    const client = new MongoClient(uri);
    try {
      await client.connect();
      const db = client.db('kreeda');
      const col = db.collection('events');
      
      // Optionally clear old
      // await col.deleteMany({});
      
      for (const ev of events) {
        // set default dates for sorting
        if (!ev.event_date) ev.event_date = '2026-06-01'; 
        
        await col.insertOne({
          ...ev,
          created_at: new Date().toISOString()
        });
      }
      console.log('Inserted events into MongoDB.');
    } finally {
      await client.close();
    }
  }
}

runScraper().catch(console.error);
