// Server-rendered landing page (no SPA boot here).
export function Landing({ user }: { user?: any }) {
  return (
    <div id="landing" class="min-h-screen bg-cream text-slate-900">
      <header class="px-5 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <a href="/" class="flex items-center gap-2 font-extrabold text-xl">
          <img src="/static/logo.svg" alt="Kreeda logo" class="w-9 h-9 rounded-2xl shadow-md" />
          <span class="tracking-tight">Kreeda</span>
        </a>
        <nav class="hidden md:flex items-center gap-6 text-sm text-slate-600">
          <a href="#features" class="hover:text-slate-900">Features</a>
          <a href="#sports" class="hover:text-slate-900">Sports</a>
          <a href="#how" class="hover:text-slate-900">How it works</a>
        </nav>
        <div class="flex items-center gap-2">
          {user ? (
            <a href="/app#/feed" class="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white/80 border border-orange-100 hover:bg-white shadow-sm">
              <span class="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-pink-500 grid place-items-center text-white font-bold"><i class="fa-solid fa-user"></i></span>
              <div class="hidden sm:block text-left">
                <p class="text-xs font-bold leading-none">{user.display_name}</p>
                <p class="text-[10px] text-slate-500 leading-none mt-1">Go to Dashboard</p>
              </div>
            </a>
          ) : (
            <>
              <a href="/app#/login" class="px-4 py-2 rounded-xl text-sm font-semibold text-slate-900 hover:bg-white/60">Log in</a>
              <a href="/app#/signup" class="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-900 text-white shadow hover:bg-slate-800">Get started</a>
            </>
          )}
        </div>
      </header>

      <section class="px-5 pt-10 pb-16 max-w-6xl mx-auto grid md:grid-cols-2 gap-10 items-center">
        <div>
          <span class="inline-flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full bg-orange-100 text-orange-700">
            <i class="fa-solid fa-bolt-lightning"></i> AI multi-agent coaching
          </span>
          <h1 class="mt-4 text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
            Train smarter for the sport <span class="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 via-pink-500 to-purple-500">you actually love</span>.
          </h1>
          <p class="mt-4 text-slate-600 text-lg max-w-lg">Personalized day-by-day plans, pose feedback, GPS tracking, and Indian events — built for athletes 30 and under.</p>
          <div class="mt-6 flex gap-3">
            <a href={user ? "/app#/feed" : "/app#/signup"} class="px-5 py-3 rounded-2xl font-semibold bg-gradient-to-r from-orange-500 to-pink-500 text-white shadow-lg hover:shadow-xl transition">
              {user ? "Open Dashboard" : "Start free"} <i class="fa-solid fa-arrow-right ml-1"></i>
            </a>
            <a href={user ? "/app#/profile" : "/app#/login"} class="px-5 py-3 rounded-2xl font-semibold bg-white/70 backdrop-blur border border-slate-200 hover:bg-white">
              {user ? "My Profile" : "I have an account"}
            </a>
          </div>
          <div class="mt-6 flex items-center gap-4 text-xs text-slate-500">
            <span><i class="fa-solid fa-shield-halved text-emerald-600"></i> PII hashed</span>
            <span><i class="fa-solid fa-eye-slash text-emerald-600"></i> No video stored</span>
            <span><i class="fa-solid fa-flag-checkered text-emerald-600"></i> Made for India</span>
          </div>
        </div>
        <div class="relative">
          <div class="glass rounded-3xl p-6 shadow-xl">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 grid place-items-center text-white"><i class="fa-solid fa-person-running"></i></div>
              <div>
                <p class="text-sm text-slate-500">Today's plan</p>
                <p class="font-bold">Easy 25 min @ Z2</p>
              </div>
              <span class="ml-auto text-xs font-semibold px-2 py-1 rounded-lg bg-orange-100 text-orange-700">AI</span>
            </div>
            <div class="mt-4 grid grid-cols-3 gap-3 text-center">
              <div class="bg-white/70 rounded-xl p-3"><p class="text-xs text-slate-500">Streak</p><p class="font-bold text-lg">7d</p></div>
              <div class="bg-white/70 rounded-xl p-3"><p class="text-xs text-slate-500">Score</p><p class="font-bold text-lg">412</p></div>
              <div class="bg-white/70 rounded-xl p-3"><p class="text-xs text-slate-500">Level</p><p class="font-bold text-lg">Amateur</p></div>
            </div>
            <div class="mt-4 p-4 rounded-2xl bg-gradient-to-r from-purple-100 to-pink-100">
              <p class="text-xs font-semibold text-purple-700">AI Coach</p>
              <p class="text-sm mt-1">Build your aerobic base before adding speed — your 10K target is on track for July.</p>
            </div>
          </div>
          <div class="absolute -bottom-6 -left-4 glass rounded-2xl px-4 py-3 shadow-lg flex items-center gap-2">
            <i class="fa-solid fa-trophy text-amber-500"></i>
            <p class="text-sm font-semibold">Pace +10% badge unlocked</p>
          </div>
        </div>
      </section>

      <section id="features" class="px-5 py-12 max-w-6xl mx-auto">
        <h2 class="text-2xl md:text-3xl font-extrabold tracking-tight">Everything you need, in one app</h2>
        <div class="mt-6 grid md:grid-cols-3 gap-4">
          {[
            { i: 'fa-route', t: 'GPS tracker', d: 'Live map, pace, splits, calories, replay.' },
            { i: 'fa-person-walking', t: 'Pose analysis', d: 'Live skeleton + voice cues. No video stored.' },
            { i: 'fa-comments', t: 'AI Coach chat', d: 'Context-aware. Refuses unsafe asks.' },
            { i: 'fa-medal', t: 'Badges & Score', d: 'Streaks, milestones, 0–1000 Journey Score.' },
            { i: 'fa-calendar-days', t: 'Indian events', d: 'TCS 10K, marathons, mini events.' },
            { i: 'fa-people-group', t: 'Buddies & Challenges', d: 'Train with people in your city.' },
            { i: 'fa-newspaper', t: 'News + AI summaries', d: 'ESPN, The Hindu, Olympics RSS.' },
            { i: 'fa-utensils', t: 'Diet & water', d: 'Indian-friendly meals, hydration.' },
            { i: 'fa-id-badge', t: 'Public profile', d: 'Optional /u/&lt;username&gt; page.' }
          ].map(f => (
            <div class="rounded-2xl p-5 bg-white shadow-sm hover:shadow-md transition">
              <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-100 to-pink-100 grid place-items-center text-orange-600">
                <i class={'fa-solid ' + f.i}></i>
              </div>
              <p class="mt-3 font-bold">{f.t}</p>
              <p class="text-sm text-slate-600 mt-1">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="sports" class="px-5 py-12 max-w-6xl mx-auto">
        <h2 class="text-2xl md:text-3xl font-extrabold tracking-tight">Sports we cover today</h2>
        <div class="mt-6 grid md:grid-cols-3 gap-4">
          <div class="rounded-2xl p-5 bg-gradient-to-br from-orange-50 to-pink-50">
            <p class="text-sm font-semibold text-orange-700">Phase 1</p>
            <p class="text-lg font-extrabold mt-1">Athletics</p>
            <p class="text-sm text-slate-600 mt-1">Marathon, Half, Sprints (100–400m), Mid-distance (800–10000m), Throws, Jumps.</p>
          </div>
          <div class="rounded-2xl p-5 bg-gradient-to-br from-emerald-50 to-teal-50">
            <p class="text-sm font-semibold text-emerald-700">Phase 2 — live</p>
            <p class="text-lg font-extrabold mt-1">Badminton</p>
            <p class="text-sm text-slate-600 mt-1">Singles, Doubles, Mixed Doubles. Footwork-first plans + skill drills.</p>
          </div>
          <div class="rounded-2xl p-5 bg-gradient-to-br from-purple-50 to-pink-50">
            <p class="text-sm font-semibold text-purple-700">Phase 2 — live</p>
            <p class="text-lg font-extrabold mt-1">Table Tennis</p>
            <p class="text-sm text-slate-600 mt-1">Singles, Doubles. Stroke + serve programs and reaction drills.</p>
          </div>
        </div>
      </section>

      <section id="how" class="px-5 py-12 max-w-6xl mx-auto">
        <h2 class="text-2xl md:text-3xl font-extrabold tracking-tight">How it works</h2>
        <ol class="mt-6 grid md:grid-cols-4 gap-4">
          {[
            { n: 1, t: 'Sign up', d: 'Email or Google. PII is hashed.' },
            { n: 2, t: 'Onboarding', d: 'Body type quiz, sport, goals.' },
            { n: 3, t: 'AI plan', d: 'Day-by-day plan + diet.' },
            { n: 4, t: 'Train & track', d: 'GPS, pose, badges, events.' }
          ].map(s => (
            <li class="rounded-2xl p-5 bg-white shadow-sm">
              <div class="w-9 h-9 rounded-xl bg-slate-900 text-white grid place-items-center font-bold">{s.n}</div>
              <p class="mt-3 font-bold">{s.t}</p>
              <p class="text-sm text-slate-600 mt-1">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer class="px-5 py-10 max-w-6xl mx-auto text-sm text-slate-500 flex flex-wrap justify-between gap-2">
        <p>© Kreeda · Made for Indian athletes ≤30.</p>
        <p>v1 · Phases 1–3 live</p>
      </footer>
    </div>
  )
}
