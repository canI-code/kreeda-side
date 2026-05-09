/* Kreeda SPA — single-file frontend.
   Hash-routed: #/login, #/signup, #/onboarding, #/feed, #/tracker, #/coach,
                #/events, #/event/:id, #/profile, #/badges, #/reports, #/pose,
                #/diet, #/news, #/leaderboards, #/buddies, #/challenges,
                #/challenge/:id, #/coaches, #/notifications, #/public/:username
*/
'use strict';

// ===================== State & helpers =====================
const State = {
  user: null,
  profile: null,
  sportsCatalog: null,
  feedCache: null,
  tutorialQueue: [],
  trackerSession: null,
  poseSession: null,
};

const api = {
  async req(path, opts = {}) {
    const r = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      ...opts,
      body: opts.body && typeof opts.body === 'object' ? JSON.stringify(opts.body) : opts.body,
    });
    let j = null;
    try { j = await r.json(); } catch { j = null; }
    if (!r.ok) throw Object.assign(new Error((j && j.error) || ('HTTP ' + r.status)), { status: r.status, data: j });
    return j;
  },
  get: (p) => api.req(p),
  post: (p, body) => api.req(p, { method: 'POST', body }),
  delete: (p) => api.req(p, { method: 'DELETE' }),
};

function $(sel, root = document) { return root.querySelector(sel); }
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function toast(msg, kind = 'info') {
  const c = $('#toast-container'); if (!c) return;
  const t = el(`<div class="toast fade-in ${kind === 'error' ? 'bg-rose-600' : ''}">${escapeHtml(msg)}</div>`);
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateY(-6px)'; setTimeout(() => t.remove(), 250); }, 2400);
}

function modal(html, onMount) {
  const root = $('#modal-root');
  root.innerHTML = '';
  const back = el(`<div class="modal-backdrop"><div class="modal-card fade-in">${html}</div></div>`);
  back.addEventListener('click', (e) => { if (e.target === back) closeModal(); });
  root.appendChild(back);
  if (onMount) onMount(back.querySelector('.modal-card'));
  return back;
}
function closeModal() { $('#modal-root').innerHTML = ''; }

function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
function fmtPace(p) { if (!p) return '—'; const m = Math.floor(p / 60), s = Math.round(p % 60); return `${m}:${String(s).padStart(2, '0')}/km`; }

// Returns a FontAwesome icon class string for a given gender value
function genderIcon(gender) {
  if (!gender) return 'fa-user';
  const g = String(gender).toLowerCase();
  if (g === 'male') return 'fa-person';
  if (g === 'female') return 'fa-person-dress';
  return 'fa-user';
}

// ===================== Router =====================
const routes = {
  '': render_landing_redirect,
  '/login': render_login,
  '/signup': render_signup,
  '/onboarding': render_onboarding,
  '/feed': render_feed,
  '/tracker': render_tracker,
  '/coach': render_coach,
  '/events': render_events,
  '/event': render_event_detail,        // /event/:id
  '/profile': render_profile,
  '/badges': render_badges,
  '/reports': render_reports,
  '/pose': render_pose,
  '/diet': render_diet,
  '/news': render_news,
  '/leaderboards': render_leaderboards,
  '/buddies': render_buddies,
  '/challenges': render_challenges,
  '/challenge': render_challenge_detail, // /challenge/:id
  '/coaches': render_coaches,
  '/admin': render_admin,
  '/notifications': render_notifications,
  '/public': render_public_profile,      // /public/:username
  '/long-term-goal': render_long_term_goal,
  '/short-goals': render_short_goals,
};

function parseHash() {
  const h = (location.hash || '').replace(/^#/, '');
  if (!h) return { path: '', params: [] };
  const parts = h.split('/').filter(Boolean);
  return { path: '/' + parts[0], params: parts.slice(1) };
}

async function route() {
  const { path, params } = parseHash();
  const handler = routes[path] || render_feed;
  const root = $('#app-root');
  root.innerHTML = '<div class="grid gap-3 mt-4"><div class="skeleton h-24"></div><div class="skeleton h-40"></div><div class="skeleton h-24"></div></div>';
  try { await handler(root, params); } catch (e) { console.error(e); root.innerHTML = `<div class="glass-card p-5 text-rose-700">Couldn't load this view. ${escapeHtml(e.message || '')}</div>`; }
  setActiveTab(path);
}
window.addEventListener('hashchange', route);

function setActiveTab(path) {
  const map = { '/feed': 'feed', '/tracker': 'tracker', '/news': 'news', '/coach': 'coach', '/events': 'events', '/profile': 'profile' };
  document.querySelectorAll('#app-tabbar .tab').forEach(a => a.classList.remove('active'));
  const k = map[path];
  if (k) document.querySelector(`#app-tabbar .tab[data-tab="${k}"]`)?.classList.add('active');
}

// ===================== Boot =====================
async function boot() {
  const shell = $('#app-shell'); if (!shell) return; // not on the SPA shell page (e.g., landing)

  // Public profile page detection on /u/<username>
  const pubMatch = location.pathname.match(/^\/u\/([^/]+)$/);
  if (pubMatch) {
    document.querySelector('#app-loader')?.classList.add('hidden');
    document.querySelector('#app-tabbar')?.classList.add('hidden');
    document.querySelector('#app-header')?.classList.remove('hidden');
    await render_public_profile($('#app-root'), [decodeURIComponent(pubMatch[1])]);
    return;
  }

  try {
    const me = await api.get('/api/auth/me');
    State.user = me.user;
    State.profile = me.profile;
  } catch (e) {
    State.user = null;
    State.profile = null;
  }

  document.querySelector('#app-loader')?.classList.add('hidden');

  if (!State.user) {
    document.querySelector('#app-header')?.classList.add('hidden');
    document.querySelector('#app-tabbar')?.classList.add('hidden');
    if (!location.hash) location.hash = '#/login';
    return route();
  }

  // Authenticated flow
  document.querySelector('#app-header')?.classList.remove('hidden');
  document.querySelector('#app-tabbar')?.classList.remove('hidden');

  $('#btn-notifs')?.addEventListener('click', () => { location.hash = '#/notifications'; });
  $('#btn-logout-global')?.addEventListener('click', async () => {
    await api.post('/api/auth/logout');
    location.href = '/';
  });
  loadNotifBadge();

  // Load sports catalog
  try { State.sportsCatalog = (await api.get('/api/catalog/sports')).sports; } catch {}

  if (!State.profile || !State.profile.onboarding_complete) {
    location.hash = '#/onboarding';
  } else if (!location.hash || location.hash === '#/login' || location.hash === '#/signup') {
    location.hash = '#/feed';
  }
  route();

  if (State.profile && State.profile.onboarding_complete && !State.profile.tutorial_complete) {
    setTimeout(() => startTutorial(), 600);
  }
}

async function loadNotifBadge() {
  try {
    const j = await api.get('/api/notifications');
    const dot = $('#notif-dot');
    if (j.unread > 0) { dot.classList.remove('hidden'); dot.textContent = String(j.unread); }
    else dot.classList.add('hidden');
  } catch {}
}

// ===================== AUTH SCREENS =====================
async function render_landing_redirect(root) { location.hash = '#/feed'; }

async function render_login(root) {
  root.innerHTML = `
    <div class="mt-8 max-w-sm mx-auto">
      <div class="text-center mb-6">
        <img src="/static/logo.svg" alt="Kreeda" class="w-14 h-14 mx-auto rounded-2xl shadow-md">
        <h1 class="text-2xl font-extrabold mt-3">Welcome back</h1>
        <p class="text-slate-500 text-sm">Log in to continue your journey</p>
      </div>
      <div class="glass-card p-5">
        <button id="btn-google" class="w-full btn-secondary flex items-center justify-center gap-2"><i class="fa-brands fa-google text-rose-500"></i> Continue with Google</button>
        <div class="my-4 flex items-center gap-2 text-xs text-slate-400"><div class="flex-1 h-px bg-slate-200"></div>or<div class="flex-1 h-px bg-slate-200"></div></div>
        <form id="form-login" class="grid gap-3">
          <label class="text-xs font-semibold text-slate-600">Email <input class="input mt-1" type="email" name="email" autocomplete="email" required></label>
          <label class="text-xs font-semibold text-slate-600">Password <input class="input mt-1" type="password" name="password" autocomplete="current-password" required></label>
          <button class="btn-primary mt-1">Log in</button>
        </form>
      </div>
      <p class="text-sm text-slate-500 mt-4 text-center">New here? <a class="text-orange-600 font-semibold" href="#/signup">Create an account</a></p>
    </div>`;
  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await api.post('/api/auth/login', { email: f.get('email'), password: f.get('password') });
      location.reload();
    } catch (err) { toast(err.message || 'Login failed', 'error'); }
  });
  $('#btn-google').addEventListener('click', () => {
    window.location.href = '/api/auth/oauth/google';
  });
}

async function render_signup(root) {
  root.innerHTML = `
    <div class="mt-8 max-w-sm mx-auto">
      <div class="text-center mb-6">
        <img src="/static/logo.svg" alt="Kreeda" class="w-14 h-14 mx-auto rounded-2xl shadow-md">
        <h1 class="text-2xl font-extrabold mt-3">Create your account</h1>
        <p class="text-slate-500 text-sm">Free • 30s setup • No video stored</p>
      </div>
      <div class="glass-card p-5">
        <button id="btn-google" class="w-full btn-secondary flex items-center justify-center gap-2"><i class="fa-brands fa-google text-rose-500"></i> Continue with Google</button>
        <div class="my-4 flex items-center gap-2 text-xs text-slate-400"><div class="flex-1 h-px bg-slate-200"></div>or<div class="flex-1 h-px bg-slate-200"></div></div>
        <form id="form-signup" class="grid gap-3">
          <label class="text-xs font-semibold text-slate-600">Display name <input class="input mt-1" name="display_name" required></label>
          <label class="text-xs font-semibold text-slate-600">Username <input class="input mt-1" name="username" pattern="[a-zA-Z0-9_]{3,24}" required></label>
          <label class="text-xs font-semibold text-slate-600">Email <input class="input mt-1" type="email" name="email" autocomplete="email" required></label>
          <label class="text-xs font-semibold text-slate-600">Password <input class="input mt-1" type="password" name="password" autocomplete="new-password" required>
            <span class="block text-[11px] text-slate-400 mt-1">Min 8 chars, mix of upper/lower/number/special.</span></label>
          <button class="btn-primary mt-1">Create account</button>
        </form>
      </div>
      <p class="text-sm text-slate-500 mt-4 text-center">Already a member? <a class="text-orange-600 font-semibold" href="#/login">Log in</a></p>
    </div>`;
  $('#form-signup').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await api.post('/api/auth/signup', {
        email: f.get('email'), password: f.get('password'),
        username: f.get('username'), display_name: f.get('display_name')
      });
      location.reload();
    } catch (err) { toast(err.message || 'Signup failed', 'error'); }
  });
  $('#btn-google').addEventListener('click', () => {
    window.location.href = '/api/auth/oauth/google';
  });
}

// ===================== ONBOARDING =====================
async function render_onboarding(root) {
  let step = (State.profile && State.profile.body_type) ? (State.profile.experience_summary ? 5 : 4) : (State.profile && State.profile.age ? 2 : 1);
  if (State.profile && State.profile.sport && State.profile.experience_summary) step = 5;
  if (State.profile && State.profile.onboarding_complete) { location.hash = '#/feed'; return; }

  function renderStep() {
    root.innerHTML = `
      <div class="mt-2">
        <div class="flex items-center justify-between mb-3 text-xs text-slate-500">
          <button class="btn-ghost" id="btn-logout"><i class="fa-solid fa-right-from-bracket"></i> Log out</button>
          <span>Step ${step} of 5</span>
        </div>
        <div class="w-full h-2 bg-orange-100 rounded-full overflow-hidden">
          <div class="h-full bg-gradient-to-r from-orange-500 to-pink-500" style="width:${step * 20}%"></div>
        </div>
        <div id="step-host" class="mt-5"></div>
      </div>`;
    $('#btn-logout').addEventListener('click', async () => { await api.post('/api/auth/logout'); location.href = '/'; });
    if (step === 1) stepPersonal();
    else if (step === 2) stepBody();
    else if (step === 3) stepSport();
    else if (step === 4) stepExperience();
    else if (step === 5) stepFinalize();
  }

  function stepPersonal() {
    $('#step-host').innerHTML = `
      <div class="glass-card p-5">
        <h2 class="text-xl font-extrabold">Tell us about you</h2>
        <p class="text-slate-500 text-sm">DOB is hashed and never stored in plain text.</p>
        <form id="frm" class="grid gap-3 mt-4">
          <label class="text-xs font-semibold">Date of birth<input type="date" class="input mt-1" name="dob" required></label>
          <label class="text-xs font-semibold">Gender
            <select class="input mt-1" name="gender" required>
              <option value="">Select</option><option>Male</option><option>Female</option><option>Other</option><option>Prefer not to say</option>
            </select>
          </label>
          <div class="grid grid-cols-2 gap-3">
            <label class="text-xs font-semibold">Height (cm)<input type="number" class="input mt-1" name="height_cm" min="120" max="220" required></label>
            <label class="text-xs font-semibold">Weight (kg)<input type="number" class="input mt-1" name="weight_kg" min="30" max="160" step="0.1" required></label>
          </div>
          <label class="text-xs font-semibold">Health issues / medications (optional)<input class="input mt-1" name="health_issues" placeholder="e.g. asthma"></label>
          <label class="text-xs font-semibold">Body deformations (optional)<input class="input mt-1" name="body_deformations" placeholder="e.g. flat feet"></label>
          <button class="btn-primary mt-2">Continue</button>
        </form>
      </div>`;
    $('#frm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const data = Object.fromEntries(f.entries());
      try {
        const r = await api.post('/api/profile/personal', data);
        toast(`BMI ${r.bmi} · age ${r.age}`);
        step = 2; renderStep();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  function stepBody() {
    const Q = [
      ['frame', 'How would you describe your natural frame?', ['Slim & narrow', 'Athletic & balanced', 'Broad & solid']],
      ['gain', 'How easily do you gain muscle?', ['Hard to gain', 'Moderate', 'Easy']],
      ['fat', 'How easily do you store fat?', ['Stays lean', 'Average', 'Stores easily']],
      ['shoulders', 'Shoulder width vs waist?', ['Similar', 'Slightly broader', 'Much broader']],
      ['endurance', 'Natural endurance is...', ['High', 'Average', 'Lower']],
      ['recovery', 'After a hard workout you recover...', ['Slowly', 'Normally', 'Quickly']],
      ['training_response', 'How quickly do you see strength gains?', ['Slowly', 'Steady', 'Fast']]
    ];
    $('#step-host').innerHTML = `
      <div class="glass-card p-5">
        <h2 class="text-xl font-extrabold">Body type quiz</h2>
        <p class="text-slate-500 text-sm">7 quick questions — our AI classifies you Ectomorph/Mesomorph/Endomorph.</p>
        <form id="frm-body" class="grid gap-4 mt-4">
          ${Q.map(([k, q, opts]) => `
            <div>
              <p class="text-sm font-semibold">${q}</p>
              <div class="grid grid-cols-1 gap-2 mt-2">
                ${opts.map((o, i) => `<label class="flex items-center gap-2 input cursor-pointer"><input type="radio" name="${k}" value="${o}" ${i === 1 ? 'checked' : ''} required>${o}</label>`).join('')}
              </div>
            </div>`).join('')}
          <button class="btn-primary">Classify me</button>
        </form>
      </div>`;
    $('#frm-body').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ans = Object.fromEntries(new FormData(e.target).entries());
      try {
        const r = await api.post('/api/profile/body-type', { answers: ans });
        toast(`You're ${r.body_type} (${Math.round(r.confidence * 100)}%)`);
        step = 3; renderStep();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  function stepSport() {
    const SPORTS = State.sportsCatalog || {};
    $('#step-host').innerHTML = `
      <div class="glass-card p-5">
        <h2 class="text-xl font-extrabold">Pick your primary sport</h2>
        <p class="text-slate-500 text-sm">You can add a secondary sport later.</p>
        <form id="frm-sport" class="grid gap-3 mt-4">
          <div class="grid grid-cols-3 gap-2">
            ${Object.entries(SPORTS).map(([id, s]) => `
              <label class="rounded-2xl border-2 border-transparent has-[input:checked]:border-orange-500 has-[input:checked]:bg-orange-50 bg-white p-4 text-center cursor-pointer">
                <input type="radio" name="sport" value="${id}" class="hidden" required>
                <i class="fa-solid ${s.icon} text-2xl text-orange-500"></i>
                <p class="mt-2 text-sm font-semibold">${escapeHtml(s.label)}</p>
              </label>`).join('')}
          </div>
          <label class="text-xs font-semibold">Discipline
            <select class="input mt-1" name="sub_sport" id="sub-sport"><option value="">Choose your sport first</option></select>
          </label>
          <button class="btn-primary mt-1">Continue</button>
        </form>
      </div>`;
    $$('input[name=sport]').forEach(r => r.addEventListener('change', e => {
      const s = SPORTS[e.target.value];
      $('#sub-sport').innerHTML = (s.sub_sports || []).map(ss => `<option value="${ss.id}">${escapeHtml(ss.label)}</option>`).join('');
    }));
    $('#frm-sport').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries());
      try { await api.post('/api/profile/sport', f); step = 4; renderStep(); }
      catch (err) { toast(err.message, 'error'); }
    });
  }

  function stepExperience() {
    $('#step-host').innerHTML = `
      <div class="glass-card p-5">
        <h2 class="text-xl font-extrabold">Tell us your experience</h2>
        <p class="text-slate-500 text-sm">Free text — our AI extracts records, injuries, and fitness level.</p>
        <form id="frm-ex" class="grid gap-3 mt-4">
          <textarea class="input min-h-[120px]" name="text" placeholder="e.g. been running 6 months, ran a 5K in 28:30, no injuries, train 3x/week" required></textarea>
          <button class="btn-primary">Extract</button>
        </form>
      </div>`;
    $('#frm-ex').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries());
      try { await api.post('/api/profile/experience', f); step = 5; renderStep(); }
      catch (err) { toast(err.message, 'error'); }
    });
  }

  async function stepFinalize() {
    $('#step-host').innerHTML = `<div class="glass-card p-5"><h2 class="text-xl font-extrabold">Finalizing your profile…</h2><div class="skeleton h-24 mt-3"></div></div>`;
    try {
      const r = await api.post('/api/profile/finalize', {});
      const plan = await api.post('/api/plan/generate', { weeks: 2 });
      const diet = await api.post('/api/plan/diet/generate', {});
      $('#step-host').innerHTML = `
        <div class="glass-card p-5">
          <h2 class="text-xl font-extrabold">You're set! 🎉</h2>
          <p class="mt-2 text-slate-700">${escapeHtml(r.summary || '')}</p>
          <div class="mt-4 grid gap-3">
            <div class="rounded-2xl p-4 bg-gradient-to-r from-orange-50 to-pink-50">
              <p class="text-xs font-semibold text-orange-700">14-day plan ready</p>
              <p class="text-sm">${escapeHtml(plan.plan && plan.plan.summary || 'Plan created')}</p>
            </div>
            <div class="rounded-2xl p-4 bg-gradient-to-r from-emerald-50 to-teal-50">
              <p class="text-xs font-semibold text-emerald-700">Daily diet</p>
              <p class="text-sm">${escapeHtml(diet.diet && diet.diet.notes || 'Indian-friendly diet plan')}</p>
            </div>
          </div>
          <button class="btn-primary w-full mt-4" id="go-feed">Open my dashboard</button>
        </div>`;
      $('#go-feed').addEventListener('click', async () => {
        await refreshProfile();
        location.hash = '#/feed';
      });
    } catch (err) { toast(err.message, 'error'); }
  }

  renderStep();
}

function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

async function refreshProfile() {
  const me = await api.get('/api/auth/me'); State.user = me.user; State.profile = me.profile;
}

// ===================== TUTORIAL =====================
function startTutorial() {
  const steps = [
    { sel: '[data-tab="feed"]', text: 'Your personalized feed: 80% your sport, 10% complementary, 10% general news.' },
    { sel: '[data-tab="tracker"]', text: 'Live GPS tracking — distance, pace, splits, calories, replay.' },
    { sel: '[data-tab="coach"]', text: 'AI Coach knows your profile and refuses unsafe asks.' },
    { sel: '[data-tab="events"]', text: 'Indian sports events — set one as a goal to rebuild your plan.' },
    { sel: '[data-tab="profile"]', text: 'Profile, badges, reports, pose analysis, leaderboards, buddies, challenges, and coaches.' },
  ];
  let i = 0;
  const spot = el(`<div class="tutorial-spot"></div>`);
  document.body.appendChild(spot);
  const card = el(`<div class="modal-backdrop"><div class="modal-card fade-in" style="max-width:22rem"><p id="ttext" class="text-sm"></p><div class="mt-4 flex justify-between"><button class="btn-ghost" id="t-skip">Skip</button><button class="btn-primary" id="t-next">Next</button></div></div></div>`);
  document.body.appendChild(card);
  function placeSpot() {
    const target = document.querySelector(steps[i].sel);
    if (!target) return;
    const r = target.getBoundingClientRect();
    spot.style.top = (r.top - 6) + 'px';
    spot.style.left = (r.left - 6) + 'px';
    spot.style.width = (r.width + 12) + 'px';
    spot.style.height = (r.height + 12) + 'px';
    $('#ttext').textContent = steps[i].text;
    $('#t-next').textContent = i === steps.length - 1 ? 'Done' : 'Next';
  }
  placeSpot();
  $('#t-skip').addEventListener('click', finish);
  $('#t-next').addEventListener('click', () => { i++; if (i >= steps.length) return finish(); placeSpot(); });
  async function finish() {
    spot.remove(); card.remove();
    try { await api.post('/api/profile/tutorial-done', {}); await refreshProfile(); } catch {}
  }
}

// ===================== FEED =====================
async function render_feed(root) {
  $('#header-title') && ($('#header-title').textContent = 'Your Dashboard');
  
  const quickLinks = [
    ['#/badges', 'fa-medal', 'Badges', 'text-amber-500'],
    ['#/reports', 'fa-chart-line', 'Reports', 'text-blue-500'],
    ['#/pose', 'fa-person-walking', 'Pose', 'text-emerald-500'],
    ['#/diet', 'fa-utensils', 'Diet', 'text-rose-500'],
    ['#/news', 'fa-newspaper', 'News', 'text-orange-500'],
    ['#/leaderboards', 'fa-ranking-star', 'Ranks', 'text-indigo-500'],
    ['#/buddies', 'fa-people-group', 'Buddies', 'text-cyan-500'],
    ['#/challenges', 'fa-flag', 'Challenges', 'text-pink-500'],
    ['#/coaches', 'fa-user-tie', 'Coach', 'text-slate-700'],
    ['#/notifications', 'fa-bell', 'Alerts', 'text-violet-500'],
  ];

  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <!-- Profile Banner -->
      <div class="glass-card p-4 flex items-center gap-3">
        <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500 to-pink-500 grid place-items-center text-white shadow-sm"><i class="fa-solid ${genderIcon(State.profile?.gender)} text-xl"></i></div>
        <div>
          <p class="text-xs text-slate-500 font-medium">Welcome back,</p>
          <p class="font-extrabold text-slate-900">${escapeHtml(State.user?.display_name || 'Athlete')}</p>
        </div>
        <div class="ml-auto text-right">
          <p class="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Primary Sport</p>
          <p class="text-xs font-bold text-orange-600">${escapeHtml(prettySport(State.profile?.sport) || '—')}</p>
        </div>
      </div>

      <!-- Quick Access Grid -->
      <div class="grid grid-cols-5 gap-2">
        ${quickLinks.map(([h, i, t, c]) => `
          <a href="${h}" class="bg-white/60 backdrop-blur-sm border border-white/40 rounded-2xl p-2 flex flex-col items-center gap-1 hover:bg-white transition shadow-sm">
            <div class="w-8 h-8 rounded-xl bg-white grid place-items-center ${c} shadow-sm border border-slate-50">
              <i class="fa-solid ${i} text-xs"></i>
            </div>
            <span class="text-[9px] font-bold text-slate-600 text-center leading-tight">${t}</span>
          </a>
        `).join('')}
      </div>

      <!-- Long Term Goal Area -->
      <div id="long-term-goal-host"></div>

      <!-- AI Warning -->
      <div id="ai-warning-host"></div>

      <!-- Short Term Event Goals -->
      <div id="short-term-goals-host"></div>

      <!-- Mini Stats Dashboard -->
      <div id="feed-stats" class="grid gap-3">
        <div class="skeleton h-48 rounded-3xl"></div>
      </div>

      <!-- Feed moved to Notifications -->
    </div>`;

  async function loadDashboardGoals() {
    try {
      const r = await api.get('/api/plan/dashboard');
      
      // AI Warning
      if (r.ai_warning) {
        $('#ai-warning-host').innerHTML = `
          <div class="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex gap-3 items-start fade-in">
            <i class="fa-solid fa-triangle-exclamation text-rose-500 mt-1"></i>
            <div>
              <p class="font-bold text-rose-700 text-sm">AI Coach Warning</p>
              <p class="text-xs text-rose-600 mt-1">${escapeHtml(r.ai_warning)}</p>
            </div>
          </div>
        `;
      } else {
        $('#ai-warning-host').innerHTML = '';
      }

      // Long Term Goal Overview
      $('#long-term-goal-host').innerHTML = `
        <a href="#/long-term-goal" class="glass-card p-4 fade-in block hover:bg-white/80 transition">
          <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-2">
              <i class="fa-solid fa-mountain-sun text-indigo-500"></i>
              <h3 class="font-bold text-sm text-slate-800">Long-Term Goal</h3>
            </div>
            <i class="fa-solid fa-arrow-right text-slate-400 text-xs"></i>
          </div>
          <p class="text-sm text-slate-600 font-medium line-clamp-2">${escapeHtml(r.long_term_goal) || '<span class="italic opacity-70">Not set. Define your ultimate vision!</span>'}</p>
        </a>
      `;

      // Short Term Goals & Plans Overview
      const activeEventPlans = r.goals.filter(g => !g.is_long_term && g.status === 'active').length;
      $('#short-term-goals-host').innerHTML = `
        <a href="#/short-goals" class="glass-card p-4 fade-in block hover:bg-white/80 transition">
          <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-2">
              <i class="fa-solid fa-bullseye text-pink-500"></i>
              <h3 class="font-bold text-sm text-slate-800">Event Goals & Plans</h3>
            </div>
            <i class="fa-solid fa-arrow-right text-slate-400 text-xs"></i>
          </div>
          <p class="text-sm text-slate-600 font-medium">You have ${activeEventPlans} active event plan(s). Tap to view, re-plan, or manage your event training.</p>
        </a>
      `;
    } catch (e) { console.error('Goals error:', e); }
  }

  async function loadStats() {
    try {
      const r = await api.get('/api/reports/summary?period=week');
      const maxKm = Math.max(...(r.by_sport || []).map(s => s.km), 1);
      const host = $('#feed-stats');
      host.innerHTML = `
        <div class="glass-card p-4">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-bold text-sm">Weekly Progress</h3>
            <span class="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-lg uppercase tracking-tighter">Last 7 Days</span>
          </div>
          
          <div class="grid grid-cols-3 gap-3 mb-4">
            <div class="bg-orange-50/50 rounded-2xl p-3 border border-orange-100/50">
              <p class="text-[10px] text-orange-600 font-bold uppercase">Distance</p>
              <p class="text-lg font-black text-slate-900">${r.distance_km}<span class="text-[10px] ml-1">km</span></p>
            </div>
            <div class="bg-pink-50/50 rounded-2xl p-3 border border-pink-100/50">
              <p class="text-[10px] text-pink-600 font-bold uppercase">Active</p>
              <p class="text-lg font-black text-slate-900">${r.minutes}<span class="text-[10px] ml-1">m</span></p>
            </div>
            <div class="bg-indigo-50/50 rounded-2xl p-3 border border-indigo-100/50">
              <p class="text-[10px] text-indigo-600 font-bold uppercase">Streak</p>
              <p class="text-lg font-black text-slate-900">${r.sessions}<span class="text-[10px] ml-1">ses</span></p>
            </div>
          </div>

          <div class="space-y-3">
            ${(r.by_sport || []).slice(0, 2).map(b => `
              <div class="grid gap-1.5">
                <div class="flex justify-between items-center text-[10px] font-bold uppercase tracking-tight text-slate-500">
                  <span class="flex items-center gap-1.5"><div class="w-1.5 h-1.5 rounded-full bg-orange-500"></div> ${prettySport(b.sport)}</span>
                  <span class="text-slate-900">${b.km} / ${maxKm} km</span>
                </div>
                <div class="h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-50">
                  <div class="h-full bg-gradient-to-r from-orange-400 to-pink-500 shadow-inner" style="width: ${(b.km / maxKm) * 100}%"></div>
                </div>
              </div>`).join('') || '<div class="py-4 text-center"><p class="text-xs text-slate-400 font-medium italic">No activity recorded this week.</p><a href="#/tracker" class="text-xs text-orange-600 font-bold mt-1 inline-block">Start tracking →</a></div>'}
          </div>
        </div>`;
    } catch (e) { console.error('Stats error:', e); }
  }

  loadDashboardGoals();
  loadStats();
  
}

function renderFeedItem(it) {
  const tag = it.tag === 'AI' ? `<span class="chip ml-auto">AI</span>` : '';
  const icon = ({ tip: 'fa-bolt', news: 'fa-newspaper', event: 'fa-calendar-day', nudge: 'fa-comment-dots', notification: 'fa-bell', complementary: 'fa-shuffle' })[it.kind] || 'fa-circle-info';
  return el(`
    <div class="glass-card p-4 fade-in">
      <div class="flex items-center gap-2">
        <i class="fa-solid ${icon} text-pink-500"></i>
        <p class="font-semibold">${escapeHtml(it.title || '')}</p>
        ${tag}
      </div>
      ${it.body ? `<p class="text-sm text-slate-600 mt-1">${escapeHtml(it.body)}</p>` : ''}
      ${it.url ? `<a href="${escapeHtml(it.url)}" target="_blank" class="text-orange-600 text-sm font-semibold mt-2 inline-block">Read source <i class="fa-solid fa-up-right-from-square text-xs"></i></a>` : ''}
    </div>`);
}

function prettySport(s) {
  if (!s) return '';
  const cat = State.sportsCatalog?.[s];
  if (cat) return cat.label;
  const map = { athletics: 'Athletics', badminton: 'Badminton', table_tennis: 'Table Tennis' };
  return map[s] || s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
}
function prettySub(sport, sub) {
  if (!sub) return '';
  const cat = State.sportsCatalog?.[sport]; if (!cat) return sub.replace(/_/g, ' ');
  return cat.sub_sports.find(s => s.id === sub)?.label || sub.replace(/_/g, ' ');
}

// ===================== LONG TERM GOAL =====================
async function render_long_term_goal(root) {
  $('#header-title') && ($('#header-title').textContent = 'Long-Term Journey');
  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <div class="flex items-center gap-2">
        <a href="#/feed" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back to Dashboard</a>
      </div>
      <div id="ltg-host"></div>
    </div>`;

  async function load() {
    try {
      const r = await api.get('/api/plan/dashboard');
      const ltgPlan = r.goals.find(g => g.is_long_term && g.status === 'active');
      
      let html = `
        <div class="glass-card p-5 fade-in mb-4">
          <div class="flex items-center gap-3 mb-3">
            <i class="fa-solid fa-mountain-sun text-2xl text-indigo-500"></i>
            <div>
              <p class="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Ultimate Vision</p>
              <h3 class="font-black text-slate-900">${escapeHtml(r.long_term_goal) || '<span class="italic text-slate-400">Not set yet.</span>'}</h3>
            </div>
            <button id="edit-ltg" class="ml-auto btn-secondary text-xs"><i class="fa-solid fa-pen"></i> Edit</button>
          </div>
          ${!ltgPlan ? `
            <div class="mt-4 border-t border-slate-100 pt-4 text-center">
              <p class="text-sm text-slate-500 mb-3">No active general plan building towards this goal.</p>
              <button class="btn-primary" id="replan-ltg">Generate Foundation Plan</button>
            </div>
          ` : `
            <div class="mt-4 border-t border-slate-100 pt-4">
              <div class="flex justify-between text-xs font-bold text-slate-600 mb-2">
                <span>Plan Progress</span>
                <span>${ltgPlan.progress_pct}%</span>
              </div>
              <div class="h-2 bg-slate-100 rounded-full overflow-hidden mb-4">
                <div class="h-full bg-indigo-500" style="width: ${ltgPlan.progress_pct}%"></div>
              </div>
              <div class="flex gap-2">
                <button class="btn-secondary w-full" id="replan-ltg"><i class="fa-solid fa-rotate-right"></i> Re-plan (Regenerate Foundation)</button>
              </div>
            </div>
          `}
        </div>
      `;
      $('#ltg-host').innerHTML = html;

      if (ltgPlan) {
        const rPlan = await api.get(`/api/plan/${ltgPlan.plan_id}`);
        const pJson = rPlan.plan.plan_json;
        
        let planHtml = `<h3 class="font-extrabold text-slate-800 text-sm uppercase tracking-wide px-1 mb-2">Day-by-Day Itinerary</h3>`;
        planHtml += `<div class="grid gap-3 bg-white rounded-2xl shadow-sm border border-slate-100 p-3 fade-in">`;

        let activeFound = false;
        const allDays = pJson.days || (pJson.weeks || []).flatMap(w => w.days || []);

        allDays.forEach((d, dIdx) => {
          const dateObj = rPlan.adherence.find(a => {
            try { return JSON.parse(a.scheduled_session || '{}').day === d.day; } catch(e) { return false; }
          });
          const dateStr = dateObj ? dayjs(dateObj.scheduled_date).format('ddd, MMM D') : `Day ${d.day}`;

          const isCompleted = dateObj?.status === 'completed';
          const isActive = !isCompleted && !activeFound;
          if (isActive) activeFound = true;
          const isLocked = !isCompleted && !isActive;

          const iconStr = isCompleted ? '<i class="fa-solid fa-circle-check text-emerald-500"></i>' : 
                          (isLocked ? '<i class="fa-solid fa-lock text-slate-300"></i>' : '<i class="fa-solid fa-circle-play text-orange-500"></i>');

          const stateClass = isLocked ? 'opacity-50 grayscale select-none' : (isActive ? 'ring-2 ring-orange-400 bg-orange-50/30' : 'hover:bg-slate-50');

          let detailsHtml = '';
          if (d.description) {
            detailsHtml += `<p class="text-xs text-slate-600 mt-1 leading-relaxed bg-orange-50/50 p-2 rounded-lg border border-orange-100/50">${escapeHtml(d.description)}</p>`;
          }
          if (d.structured_details) {
            detailsHtml += `<div class="mt-2 flex flex-wrap gap-1">`;
            if (d.structured_details.distance_km) detailsHtml += `<span class="chip chip-blue">${d.structured_details.distance_km} km</span>`;
            if (d.structured_details.pace) detailsHtml += `<span class="chip chip-orange">${escapeHtml(d.structured_details.pace)}</span>`;
            if (d.structured_details.duration_mins) detailsHtml += `<span class="chip bg-slate-100 text-slate-600">${d.structured_details.duration_mins} mins</span>`;
            detailsHtml += `</div>`;

            if (d.structured_details.exercises && d.structured_details.exercises.length > 0) {
              detailsHtml += `<div class="mt-2 text-[10px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                <p class="font-bold mb-1 uppercase tracking-wider">Exercises:</p>
                <ul class="list-disc pl-4 space-y-0.5">
                  ${d.structured_details.exercises.map(ex => `<li>${escapeHtml(ex.name)}: ${ex.sets}x${ex.reps} (Rest: ${escapeHtml(ex.rest || '-')})</li>`).join('')}
                </ul>
              </div>`;
            }
          }

          planHtml += `
            <div class="flex items-start gap-3 p-3 rounded-xl border border-slate-100 transition ${stateClass}">
              <div class="mt-1 text-lg">${iconStr}</div>
              <div class="flex-1">
                <div class="flex justify-between items-start">
                  <p class="font-bold text-sm text-slate-800">${dateStr} &middot; ${d.rest ? 'Rest Day' : escapeHtml(d.type || 'Workout')}</p>
                  ${isActive && dateObj ? `<button class="btn-primary text-[10px] py-1 px-2 uppercase tracking-wide shadow-sm" data-log="${dateObj._id}">Log Stats</button>` : ''}
                </div>
                ${!d.rest ? detailsHtml : (d.structured_details?.activity ? `<p class="text-xs text-emerald-600 mt-1 italic">${escapeHtml(d.structured_details.activity)}</p>` : '')}

                ${isCompleted && dateObj?.actual_performance ? `
                  <div class="mt-2 text-[10px] bg-emerald-50 text-emerald-700 p-2 rounded-lg border border-emerald-100">
                    <p><span class="font-bold">Actual:</span> ${escapeHtml(dateObj.actual_performance)}</p>
                    ${dateObj.fatigue ? `<p><span class="font-bold">Fatigue:</span> ${dateObj.fatigue}/5</p>` : ''}
                    ${dateObj.notes ? `<p class="italic mt-1">"${escapeHtml(dateObj.notes)}"</p>` : ''}
                  </div>
                ` : ''}
              </div>
            </div>`;
        });

        planHtml += `</div>`;

        $('#ltg-host').innerHTML += planHtml;
        
        // Attach log handlers
        $$('#ltg-host [data-log]').forEach(btn => btn.addEventListener('click', () => {
          showFeedbackModal(btn.dataset.log, load);
        }));
      }

      $('#edit-ltg').addEventListener('click', () => {
        modal(`<h3 class="font-bold">Edit Long-Term Goal</h3>
          <form id="frm-ltg" class="grid gap-2 mt-3">
            <textarea class="input min-h-[80px]" name="goal" placeholder="e.g. Break 3 hours in the marathon...">${escapeHtml(r.long_term_goal || '')}</textarea>
            <div class="flex gap-2 mt-2"><button type="button" class="btn-ghost ml-auto" id="cancel">Cancel</button><button class="btn-primary">Save</button></div>
          </form>`, (card) => {
          card.querySelector('#cancel').addEventListener('click', closeModal);
          card.querySelector('#frm-ltg').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await api.post('/api/profile/long-term-goal', { goal: e.target.goal.value });
              closeModal(); toast('Saved!'); load();
            } catch (err) { toast(err.message, 'error'); }
          });
        });
      });

      $('#replan-ltg')?.addEventListener('click', async () => {
        try {
          toast('Generating AI plan...');
          await api.post('/api/plan/generate', { goal_id: null });
          toast('Plan ready!');
          load();
        } catch (err) { toast(err.message, 'error'); }
      });

      $('#view-ltg-plan')?.addEventListener('click', async () => {
        try {
          const rPlan = await api.get(`/api/plan/${ltgPlan.plan_id}`);
          render_plan_modal(rPlan.plan.plan_json, rPlan.adherence);
        } catch (err) { toast(err.message, 'error'); }
      });

    } catch (e) { toast(e.message, 'error'); }
  }
  load();
}

// ===================== SHORT GOALS =====================
async function render_short_goals(root) {
  $('#header-title') && ($('#header-title').textContent = 'Event Plans');
  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <div class="flex items-center gap-2">
        <a href="#/feed" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back to Dashboard</a>
      </div>
      <div id="sg-host" class="grid gap-3"></div>
    </div>`;

  async function load() {
    try {
      const r = await api.get('/api/plan/dashboard');
      const eventGoals = r.goals.filter(g => !g.is_long_term);
      
      if (eventGoals.length === 0) {
        $('#sg-host').innerHTML = `
          <div class="glass-card p-8 text-center fade-in">
            <i class="fa-solid fa-bullseye text-4xl text-slate-200 mb-3"></i>
            <p class="text-slate-500 font-medium">You don't have any event-specific plans yet.</p>
            <a href="#/events" class="btn-primary mt-4 inline-block">Find an Event</a>
          </div>
        `;
        return;
      }

      $('#sg-host').innerHTML = eventGoals.map(g => {
        const isQuitted = g.status === 'quitted';
        return `
        <div class="glass-card p-4 fade-in ${isQuitted ? 'opacity-75 grayscale' : ''}">
          <div class="flex justify-between items-start mb-2">
            <div>
              <p class="font-bold text-sm text-slate-900">${escapeHtml(g.goal?.title || 'Event Plan')}</p>
              ${g.goal?.target_date ? `<p class="text-[10px] text-slate-500 font-medium">Target: ${dayjs(g.goal.target_date).format('DD MMM YYYY')}</p>` : ''}
            </div>
            <span class="${isQuitted ? 'bg-slate-200 text-slate-500' : 'bg-pink-100 text-pink-700'} text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">${isQuitted ? 'Quitted' : 'Active'}</span>
          </div>
          
          <p class="text-xs text-slate-600 mt-2">${escapeHtml(g.plan_summary)}</p>
          
          <div class="flex justify-between text-[10px] font-bold text-slate-500 mt-3 mb-1">
            <span>Progress</span>
            <span>${g.progress_pct}%</span>
          </div>
          <div class="h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full ${isQuitted ? 'bg-slate-400' : 'bg-pink-500'}" style="width: ${g.progress_pct}%"></div>
          </div>
          
          ${!isQuitted ? `
            <div class="mt-4 flex flex-wrap gap-2">
              <button class="btn-primary text-xs py-1.5 flex-1" data-view="${g.plan_id}">View Plan</button>
              <button class="btn-secondary text-xs py-1.5 px-3" data-replan="${g.goal?._id || ''}"><i class="fa-solid fa-rotate-right"></i></button>
              <button class="bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold px-3 rounded-xl transition" data-quit="${g.plan_id}"><i class="fa-solid fa-xmark"></i></button>
            </div>
          ` : ''}
        </div>
      `}).join('');

      $$('#sg-host [data-view]').forEach(btn => btn.addEventListener('click', async () => {
        try {
          const rPlan = await api.get(`/api/plan/${btn.dataset.view}`);
          render_plan_modal(rPlan.plan.plan_json, rPlan.adherence, load);
        } catch (err) { toast(err.message, 'error'); }
      }));

      $$('#sg-host [data-replan]').forEach(btn => btn.addEventListener('click', async () => {
        try {
          toast('Re-planning with AI...');
          await api.post('/api/plan/generate', { goal_id: btn.dataset.replan });
          toast('Plan rebuilt!'); load();
        } catch (err) { toast(err.message, 'error'); }
      }));

      $$('#sg-host [data-quit]').forEach(btn => btn.addEventListener('click', async () => {
        if (!confirm('Are you sure you want to quit this plan?')) return;
        try {
          await api.post(`/api/plan/${btn.dataset.quit}/quit`, {});
          toast('Plan quitted.'); load();
        } catch (err) { toast(err.message, 'error'); }
      }));

    } catch (e) { toast(e.message, 'error'); }
  }
  load();
}

function showFeedbackModal(adherenceId, onComplete) {
  modal(`<h3 class="font-bold">Log Workout Stats</h3>
    <form id="frm-log-stats" class="grid gap-3 mt-3">
      <label class="text-xs font-semibold text-slate-700">Actual Performance
        <textarea class="input mt-1 min-h-[60px]" name="actual_performance" placeholder="e.g., ran 5.2km in 30 mins, completed all squat sets..." required></textarea>
      </label>
      <label class="text-xs font-semibold text-slate-700">Fatigue Level (1-5)
        <div class="flex justify-between items-center mt-2 px-2">
          <span class="text-[10px] text-slate-500">1 (Great)</span>
          <input type="range" name="fatigue" min="1" max="5" value="3" class="flex-1 mx-3" required>
          <span class="text-[10px] text-slate-500">5 (Exhausted)</span>
        </div>
      </label>
      <label class="text-xs font-semibold text-slate-700">Notes / Pain
        <input class="input mt-1" name="notes" placeholder="Any pain or issues?">
      </label>
      <div class="flex gap-2 mt-2">
        <button type="button" class="btn-ghost ml-auto" id="cancel-log">Cancel</button>
        <button type="submit" class="btn-primary">Save & Unlock Next</button>
      </div>
    </form>`, (card) => {
    card.querySelector('#cancel-log').addEventListener('click', closeModal);
    card.querySelector('#frm-log-stats').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const payload = {
          status: 'completed',
          actual_performance: e.target.actual_performance.value,
          fatigue: Number(e.target.fatigue.value),
          notes: e.target.notes.value
        };
        await api.post(`/api/plan/adherence/${adherenceId}`, payload);
        closeModal(); toast('Workout logged! Next day unlocked.');
        if (onComplete) onComplete();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

function render_plan_modal(pJson, adherence, onRefreshNeeded) {
  let planHtml = `<h3 class="font-bold mb-3 text-lg">${escapeHtml(pJson.summary || 'Training Plan')}</h3>`;
  try {
    const parsed = typeof pJson === 'string' ? JSON.parse(pJson) : pJson;
    planHtml += `<div class="grid gap-3 bg-white rounded-2xl shadow-sm border border-slate-100 p-3 fade-in" id="modal-plan-list">`;
    let activeFound = false;

    const allDays = parsed.days || (parsed.weeks || []).flatMap(w => w.days || []);

    allDays.forEach((d, dIdx) => {
      const dateObj = adherence.find(a => {
        try { return JSON.parse(a.scheduled_session || '{}').day === d.day; } catch(e) { return false; }
      });
      const dateStr = dateObj ? dayjs(dateObj.scheduled_date).format('ddd, MMM D') : `Day ${d.day}`;
      
      const isCompleted = dateObj?.status === 'completed';
      const isActive = !isCompleted && !activeFound;
      if (isActive) activeFound = true;
      const isLocked = !isCompleted && !isActive;

      const iconStr = isCompleted ? '<i class="fa-solid fa-circle-check text-emerald-500"></i>' : 
                      (isLocked ? '<i class="fa-solid fa-lock text-slate-300"></i>' : '<i class="fa-solid fa-circle-play text-orange-500"></i>');
      
      const stateClass = isLocked ? 'opacity-50 grayscale select-none' : (isActive ? 'ring-2 ring-orange-400 bg-orange-50/30' : 'hover:bg-slate-50');

      let detailsHtml = '';
      if (d.description) {
        detailsHtml += `<p class="text-xs text-slate-600 mt-1 leading-relaxed">${escapeHtml(d.description)}</p>`;
      }
      if (d.structured_details) {
        detailsHtml += `<div class="mt-2 flex flex-wrap gap-1">`;
        if (d.structured_details.distance_km) detailsHtml += `<span class="chip chip-blue">${d.structured_details.distance_km} km</span>`;
        if (d.structured_details.pace) detailsHtml += `<span class="chip chip-orange">${escapeHtml(d.structured_details.pace)}</span>`;
        if (d.structured_details.duration_mins) detailsHtml += `<span class="chip bg-slate-100 text-slate-600">${d.structured_details.duration_mins} mins</span>`;
        detailsHtml += `</div>`;

        if (d.structured_details.exercises && d.structured_details.exercises.length > 0) {
          detailsHtml += `<div class="mt-2 text-[10px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
            <p class="font-bold mb-1 uppercase tracking-wider">Exercises:</p>
            <ul class="list-disc pl-4 space-y-0.5">
              ${d.structured_details.exercises.map(ex => `<li>${escapeHtml(ex.name)}: ${ex.sets}x${ex.reps} (Rest: ${escapeHtml(ex.rest || '-')})</li>`).join('')}
            </ul>
          </div>`;
        }
      }

      planHtml += `
        <div class="bg-white rounded-lg p-3 border border-slate-100 flex items-start gap-3 shadow-sm transition ${stateClass}">
          <div class="mt-0.5 text-lg">${iconStr}</div>
          <div class="flex-1">
            <div class="flex justify-between items-start">
              <p class="font-bold text-sm text-slate-800">${dateStr} &middot; ${d.rest ? 'Rest Day' : escapeHtml(d.type || 'Workout')}</p>
              ${isActive && dateObj ? `<button class="btn-primary text-[10px] py-1 px-2 uppercase tracking-wide shadow-sm" data-log-modal="${dateObj._id}">Log Stats</button>` : ''}
            </div>
            ${!d.rest ? detailsHtml : (d.structured_details?.activity ? `<p class="text-xs text-emerald-600 mt-1 italic">${escapeHtml(d.structured_details.activity)}</p>` : '')}
            
            ${isCompleted && dateObj?.actual_performance ? `
              <div class="mt-2 text-[10px] bg-emerald-50 text-emerald-700 p-2 rounded-lg border border-emerald-100">
                <p><span class="font-bold">Actual:</span> ${escapeHtml(dateObj.actual_performance)}</p>
                ${dateObj.fatigue ? `<p><span class="font-bold">Fatigue:</span> ${dateObj.fatigue}/5</p>` : ''}
                ${dateObj.notes ? `<p class="italic mt-1">"${escapeHtml(dateObj.notes)}"</p>` : ''}
              </div>
            ` : ''}
          </div>
        </div>`;
    });
    planHtml += `</div>`;
  } catch (e) {
    planHtml += `<p class="text-sm text-slate-500">Could not parse plan details.</p>`;
  }
  planHtml += `<div class="mt-4"><button class="btn-primary w-full" id="close-plan-modal">Close</button></div>`;
  
  modal(planHtml, (card) => {
    card.querySelector('#close-plan-modal').addEventListener('click', closeModal);
    $$('#modal-plan-list [data-log-modal]', card).forEach(btn => btn.addEventListener('click', () => {
      // Close current modal, show log modal, then refresh parent
      closeModal();
      showFeedbackModal(btn.dataset.logModal, onRefreshNeeded);
    }));
  });
}
async function render_tracker(root) {
  $('#header-title') && ($('#header-title').textContent = 'GPS tracker');
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <div class="glass-card p-4">
        <div class="flex items-center gap-2">
          <select id="t-type" class="input max-w-[120px]">
            <option value="run">Run</option><option value="cycle">Cycle</option><option value="walk">Walk</option>
          </select>
          <button id="t-start" class="btn-primary ml-auto"><i class="fa-solid fa-play"></i> Start</button>
          <button id="t-stop" class="btn-danger hidden"><i class="fa-solid fa-stop"></i> Stop</button>
        </div>
        <div id="map" class="mt-3 bg-slate-100"></div>
        <div class="grid grid-cols-4 gap-2 mt-3 text-center">
          <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Time</p><p id="t-time" class="font-bold">0:00</p></div>
          <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Distance</p><p id="t-dist" class="font-bold">0.00 km</p></div>
          <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Pace</p><p id="t-pace" class="font-bold">—</p></div>
          <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Speed</p><p id="t-speed" class="font-bold">0 km/h</p></div>
        </div>
        <div id="t-splits" class="mt-2 text-xs text-slate-500"></div>
      </div>
      <div class="glass-card p-4">
        <div class="flex items-center gap-2"><h3 class="font-bold">Recent activities</h3><a href="#/reports" class="ml-auto text-sm text-orange-600 font-semibold">Reports →</a></div>
        <div id="recent-list" class="grid gap-2 mt-3"></div>
      </div>
    </div>`;
  await ensureLeaflet();
  const map = L.map('map', { zoomControl: false }).setView([12.9716, 77.5946], 14); // Bengaluru default
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OSM' }).addTo(map);
  let line = L.polyline([], { color: '#ec4899', weight: 5 }).addTo(map);
  let marker = null;

  let session = null;
  let watchId = null;
  let timerId = null;

  $('#t-start').addEventListener('click', () => {
    if (!navigator.geolocation) { toast('Geolocation not available', 'error'); return; }
    session = { start: Date.now(), points: [], distance: 0, lastPt: null, splits: [], lastKm: 0, type: $('#t-type').value };
    $('#t-start').classList.add('hidden'); $('#t-stop').classList.remove('hidden');
    timerId = setInterval(updateTimer, 1000);
    watchId = navigator.geolocation.watchPosition(pos => onPosition(pos), err => toast(err.message, 'error'), { enableHighAccuracy: true, maximumAge: 1000 });
    toast('Tracking started');
  });
  $('#t-stop').addEventListener('click', stopAndSave);

  function updateTimer() {
    const sec = Math.round((Date.now() - session.start) / 1000);
    $('#t-time').textContent = fmtDur(sec);
    if (session.distance > 0) {
      const pace = sec / (session.distance / 1000);
      $('#t-pace').textContent = fmtPace(pace);
      $('#t-speed').textContent = ((session.distance / 1000) / (sec / 3600)).toFixed(1) + ' km/h';
    }
  }
  function onPosition(pos) {
    const { latitude: lat, longitude: lng } = pos.coords;
    const pt = [lat, lng, Date.now()];
    if (session.lastPt) {
      const d = haversine(session.lastPt[0], session.lastPt[1], lat, lng);
      if (d > 1 && d < 200) session.distance += d;
    }
    session.lastPt = pt;
    session.points.push(pt);
    line.addLatLng([lat, lng]);
    if (!marker) marker = L.marker([lat, lng]).addTo(map); else marker.setLatLng([lat, lng]);
    map.setView([lat, lng], 16);
    $('#t-dist').textContent = (session.distance / 1000).toFixed(2) + ' km';
    const km = Math.floor(session.distance / 1000);
    if (km > session.lastKm) {
      const total = (Date.now() - session.start) / 1000;
      const splitTime = total - (session.splits.reduce((a, b) => a + b.sec, 0));
      session.splits.push({ km, sec: splitTime });
      session.lastKm = km;
      $('#t-splits').innerHTML = session.splits.map(s => `<span class="chip mr-1">${s.km} km · ${fmtDur(s.sec)}</span>`).join('');
    }
  }
  async function stopAndSave() {
    if (timerId) clearInterval(timerId);
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    $('#t-start').classList.remove('hidden'); $('#t-stop').classList.add('hidden');
    if (!session || session.points.length < 2) { toast('Not enough data to save'); session = null; return; }
    const duration_sec = Math.round((Date.now() - session.start) / 1000);
    try {
      const r = await api.post('/api/activities/', {
        type: session.type, distance_m: Math.round(session.distance), duration_sec,
        route: session.points, splits: session.splits, started_at: new Date(session.start).toISOString()
      });
      toast(`Saved! ${r.summary.distance_m / 1000} km · ${fmtPace(r.summary.avg_pace_sec_per_km)}`);
      if (r.badges?.length) toast(`+${r.badges.length} badge${r.badges.length > 1 ? 's' : ''} earned`);
      loadRecent(); loadNotifBadge();
    } catch (e) { toast(e.message, 'error'); }
    session = null;
  }
  async function loadRecent() {
    const j = await api.get('/api/activities/?limit=5');
    $('#recent-list').innerHTML = (j.activities || []).map(a => `
      <div class="flex items-center gap-3 p-3 bg-white rounded-xl">
        <i class="fa-solid ${a.type === 'cycle' ? 'fa-bicycle' : 'fa-person-running'} text-pink-500"></i>
        <div>
          <p class="font-semibold">${(a.distance_m / 1000).toFixed(2)} km · ${fmtDur(a.duration_sec)}</p>
          <p class="text-xs text-slate-500">${dayjs(a.started_at).format('DD MMM, HH:mm')} · ${fmtPace(a.avg_pace_sec_per_km)}</p>
        </div>
        <span class="ml-auto chip-blue chip">${prettySport(a.sport)}</span>
      </div>`).join('') || `<p class="text-sm text-slate-500">No activities yet.</p>`;
  }
  loadRecent();
}

function haversine(a1, b1, a2, b2) {
  const R = 6371000, toRad = (x) => x * Math.PI / 180;
  const dLat = toRad(a2 - a1), dLng = toRad(b2 - b1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

let _leaflet_loading = null;
function ensureLeaflet() {
  if (window.L) return Promise.resolve();
  if (_leaflet_loading) return _leaflet_loading;
  return _leaflet_loading = new Promise((res) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => res(); document.head.appendChild(s);
  });
}

// ===================== COACH =====================
async function render_coach(root) {
  $('#header-title') && ($('#header-title').textContent = 'AI Coach');
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <div class="glass-card p-4">
        <p class="text-sm text-slate-500"><i class="fa-solid fa-shield-halved text-emerald-600"></i> The coach refuses unsafe requests (e.g., training through pain or unrealistic deadlines).</p>
      </div>
      <div id="chat-window" class="grid gap-2 max-h-[55vh] overflow-y-auto pr-1"></div>
      <form id="chat-form" class="glass-card p-3 flex gap-2 sticky bottom-20">
        <input class="input flex-1" id="chat-input" placeholder="Ask the coach…" autocomplete="off" required>
        <button class="btn-primary"><i class="fa-solid fa-paper-plane"></i></button>
      </form>
    </div>`;
  async function load() {
    const j = await api.get('/api/coach/history');
    const w = $('#chat-window'); w.innerHTML = '';
    const items = j.history || [];
    for (const h of items) {
      if (h.user_msg) w.appendChild(bubble('user', h.user_msg));
      if (h.ai_reply) w.appendChild(bubble('assistant', h.ai_reply));
    }
    if (!items.length) w.appendChild(bubble('assistant', `Hi ${State.user.display_name.split(' ')[0]} — I'm your AI Coach. Ask me anything about your training, diet, or upcoming events.`));
    w.scrollTop = w.scrollHeight;
  }
  function bubble(role, text) {
    const isUser = role === 'user';
    return el(`<div class="flex ${isUser ? 'justify-end' : ''}"><div class="${isUser ? 'bg-orange-500 text-white' : 'glass-card text-slate-800'} max-w-[80%] px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap">${escapeHtml(text)}</div></div>`);
  }
  $('#chat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('#chat-input'); const q = inp.value.trim(); if (!q) return; inp.value = '';
    const w = $('#chat-window');
    w.appendChild(bubble('user', q));
    const thinking = el(`<div class="flex"><div class="glass-card text-slate-500 px-4 py-2 rounded-2xl text-sm">thinking…</div></div>`);
    w.appendChild(thinking); w.scrollTop = w.scrollHeight;
    try {
      const r = await api.post('/api/coach/ask', { question: q });
      thinking.remove();
      w.appendChild(bubble('assistant', r.text));
      if (r.refused) toast('Coach refused — safety guard');
    } catch (err) { thinking.remove(); toast(err.message, 'error'); }
    w.scrollTop = w.scrollHeight;
  });
  load();
}

// ===================== EVENTS =====================
async function render_events(root) {
  $('#header-title') && ($('#header-title').textContent = 'Events');
  
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <div class="glass-card p-3 flex flex-wrap gap-2 items-center justify-between">
        <div class="flex gap-2 items-center">
          <span class="chip-blue chip">All sports</span>
          <span class="text-xs text-slate-500">Next 6–12 months</span>
        </div>
        <button id="refresh-events" class="btn-secondary text-xs py-1.5 px-3"><i class="fa-solid fa-rotate mr-1"></i> Refresh</button>
      </div>
      <div id="ev-list" class="grid gap-3"></div>
    </div>`;

  async function load() {
    const j = await api.get('/api/events/?upcoming=true');
    const events = j.events || [];

    $('#ev-list').innerHTML = events.map(e => `
      <div class="glass-card p-4 fade-in">
        <div class="flex items-start gap-2">
          <p class="font-bold flex-1 leading-tight">${escapeHtml(e.title)}</p>
          <div class="flex flex-col gap-1 items-end">
            <span class="chip-blue chip text-[10px]">${prettySport(e.sport)}</span>
          </div>
        </div>
        <p class="text-xs font-semibold text-slate-500 mt-1 uppercase tracking-wider">${dayjs(e.event_date).format('DD MMM YYYY')}${e.location ? ' · ' + escapeHtml(e.location) : ''}</p>
        ${e.overview || e.description ? `<p class="text-sm mt-2 text-slate-600 leading-relaxed">${escapeHtml(e.overview || e.description)}</p>` : ''}
        <div class="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
          ${e.registration_deadline ? `<span class="chip bg-rose-50 text-rose-600 border border-rose-100">Deadline: ${dayjs(e.registration_deadline).format('DD MMM')}</span>` : ''}
          ${e.price ? `<span class="chip bg-emerald-50 text-emerald-700 border border-emerald-100">${escapeHtml(e.price)}</span>` : ''}
        </div>
        <div class="mt-4 flex gap-2 flex-wrap">
          <button class="btn-primary text-xs py-1.5 flex-1 shadow-sm" data-id="${e.id}">Set as goal</button>
          ${e.registration_url ? `<a class="btn-secondary text-xs py-1.5 flex-1 text-center" target="_blank" href="${escapeHtml(e.registration_url)}">Source <i class="fa-solid fa-up-right-from-square ml-1 text-[10px]"></i></a>` : `<a class="btn-secondary text-xs py-1.5 flex-1 text-center" href="#/event/${e.id}">Details</a>`}
        </div>
      </div>`).join('') || `
        <div class="glass-card p-8 text-center">
          <div class="w-12 h-12 bg-slate-100 rounded-full grid place-items-center mx-auto mb-3"><i class="fa-solid fa-calendar-xmark text-slate-400"></i></div>
          <p class="text-sm text-slate-500 font-medium">No upcoming events found.</p>
          <p class="text-xs text-slate-400 mt-1">Try changing filters or refreshing the AI fetcher.</p>
        </div>`;
        
    $$('#ev-list [data-id]').forEach(b => b.addEventListener('click', async () => {
      try {
        const r = await api.post(`/api/events/${b.dataset.id}/set-goal`, {});
        await api.post('/api/plan/generate', { goal_id: r.goal_id });
        toast('Goal set & plan rebuilt');
      } catch (e) { toast(e.message, 'error'); }
    }));
  }

  $('#refresh-events').addEventListener('click', async () => {
    const btn = $('#refresh-events');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-sparkles animate-pulse text-pink-500 mr-1"></i> AI Scraping...';
    
    $('#ev-list').innerHTML = `
      <div class="relative py-12 text-center overflow-hidden glass-card fade-in">
        <div class="absolute inset-0 bg-gradient-to-b from-indigo-50/0 via-indigo-100/30 to-indigo-50/0 animate-scan"></div>
        <i class="fa-solid fa-magnifying-glass-location text-4xl text-indigo-400 mb-3 animate-bounce"></i>
        <p class="text-sm font-bold text-slate-800">Kreeda AI is hunting for upcoming events...</p>
        <p class="text-xs text-slate-500 mt-1">Scanning the web for the next 6–12 months of events.</p>
      </div>
      <div class="skeleton h-32 mt-4"></div>`;
      
    try {
      const r = await api.post('/api/events/refresh', {});
      toast(`+${r.inserted} new events found!`);
      load();
    } catch (e) {
      toast(e.message, 'error');
      load();
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });

  load();
}

async function render_event_detail(root, params) {
  const id = params[0];
  $('#header-title') && ($('#header-title').textContent = 'Event');
  root.innerHTML = `<div class="skeleton h-32 mt-3"></div>`;
  try {
    const j = await api.get(`/api/events/${id}`);
    const e = j.event;
    root.innerHTML = `
      <div class="grid gap-3 mt-2">
        <a href="#/events" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>
        <div class="glass-card p-5">
          <p class="font-extrabold text-xl">${escapeHtml(e.title)}</p>
          <p class="text-sm text-slate-600 mt-1">${escapeHtml(e.location || '')} · ${dayjs(e.event_date).format('DD MMM YYYY')}</p>
          <p class="text-sm mt-2">${escapeHtml(e.overview || e.description || '')}</p>
          <div class="mt-3 flex gap-2 flex-wrap">
            <button class="btn-primary text-sm" id="ev-goal">Set as goal</button>
            ${e.registration_url ? `<a class="btn-secondary text-sm" target="_blank" href="${escapeHtml(e.registration_url)}">Register</a>` : ''}
            ${e.is_platform_mini_event ? `<button class="btn-secondary text-sm" id="ev-submit">Submit my result</button>` : ''}
          </div>
        </div>
        ${e.is_platform_mini_event ? `<div class="glass-card p-4">
          <h3 class="font-bold">Leaderboard</h3>
          <div class="mt-2 grid gap-2">
            ${(j.leaderboard || []).map((r, i) => `<div class="flex items-center gap-2 p-2 bg-white rounded-xl"><span class="w-6 text-center font-bold">${i + 1}</span><span>${escapeHtml(r.display_name || r.username)}</span><span class="ml-auto chip">${r.metric_value} ${escapeHtml(r.metric_unit)}</span></div>`).join('') || '<p class="text-sm text-slate-500">No submissions yet.</p>'}
          </div>
        </div>` : ''}
      </div>`;
    $('#ev-goal').addEventListener('click', async () => {
      try { 
        const r = await api.post(`/api/events/${id}/set-goal`, {}); 
        await api.post('/api/plan/generate', { goal_id: r.goal_id }); 
        toast('Goal set & plan rebuilt'); 
      } catch (er) { toast(er.message, 'error'); }
    });
    $('#ev-submit')?.addEventListener('click', () => {
      modal(`<h3 class="font-bold">Submit your result</h3>
        <form id="frm-sub" class="grid gap-2 mt-3">
          <label class="text-xs font-semibold">Value (${escapeHtml(e.metric_label || e.metric_unit || 'metric')})<input class="input mt-1" name="metric_value" type="number" step="0.01" required></label>
          <label class="text-xs font-semibold">Notes<input class="input mt-1" name="notes"></label>
          <div class="flex gap-2 mt-2"><button type="button" class="btn-ghost ml-auto" id="cancel">Cancel</button><button class="btn-primary">Submit</button></div>
        </form>`, (card) => {
        card.querySelector('#cancel').addEventListener('click', closeModal);
        card.querySelector('#frm-sub').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const f = Object.fromEntries(new FormData(ev.target).entries());
          try { await api.post(`/api/events/${id}/submit`, { metric_value: Number(f.metric_value), metric_unit: e.metric_unit || 'count', notes: f.notes }); closeModal(); toast('Submitted!'); render_event_detail(root, params); } catch (er) { toast(er.message, 'error'); }
        });
      });
    });
  } catch (er) { root.innerHTML = `<p class="text-rose-700 mt-4">${escapeHtml(er.message)}</p>`; }
}

// ===================== PROFILE =====================
async function render_profile(root) {
  $('#header-title') && ($('#header-title').textContent = 'Profile');
  await refreshProfile();
  const score = await api.get('/api/badges/score').catch(() => ({ overall: { score: 0 }, level: 'Rookie', sport_scores: [] }));
  const links = [
    ['#/badges', 'fa-medal', 'Badges & Score', 'Streaks, milestones, level.'],
    ['#/reports', 'fa-chart-line', 'Reports', 'Weekly, monthly, yearly.'],
    ['#/pose', 'fa-person-walking', 'Pose analysis', 'Live & record-and-analyze.'],
    ['#/diet', 'fa-utensils', 'Diet & water', 'Plan, log meals, hydration.'],
    ['#/news', 'fa-newspaper', 'News', 'RSS + AI summaries.'],
    ['#/leaderboards', 'fa-ranking-star', 'Leaderboards', 'By age & sport (opt-in).'],
    ['#/buddies', 'fa-people-group', 'Buddies', 'Train with people nearby.'],
    ['#/challenges', 'fa-flag', 'Challenges', 'Group goals, shared progress.'],
    ['#/coaches', 'fa-user-tie', 'Coaches', 'Verified human coaches.'],
    ['#/notifications', 'fa-bell', 'Notifications', 'Activity from Kreeda.'],
  ];
  const sportsCat = State.sportsCatalog || {};
  const p = State.profile || {};
  const sportScores = score.sport_scores || [];
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <div class="glass-card p-5">
        <div class="flex items-center gap-3">
          <div class="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-pink-500 grid place-items-center text-white text-xl font-bold"><i class="fa-solid ${genderIcon(State.profile?.gender)} text-2xl"></i></div>
          <div>
            <p class="font-extrabold text-lg">${escapeHtml(State.user.display_name)}</p>
            <p class="text-sm text-slate-500">@${escapeHtml(State.user.username)} · ${prettySport(p.sport)}${p.sub_sport ? ' · ' + escapeHtml(prettySub(p.sport, p.sub_sport)) : ''}</p>
          </div>
          <button id="logout" class="ml-auto btn-ghost text-sm"><i class="fa-solid fa-right-from-bracket"></i></button>
        </div>
        ${p.ai_profile_summary ? `<p class="text-sm text-slate-700 mt-3">${escapeHtml(p.ai_profile_summary)}</p>` : ''}
        <div class="grid grid-cols-3 gap-2 mt-3 text-center">
          <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Score</p><p class="font-bold">${score.overall?.score || 0}</p></div>
          <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Level</p><p class="font-bold">${escapeHtml(score.level || 'Rookie')}</p></div>
          <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">BMI</p><p class="font-bold">${p.bmi || '—'}</p></div>
        </div>
      </div>

      <div class="glass-card p-4">
        <h3 class="font-bold flex items-center gap-2"><i class="fa-solid fa-shuffle text-pink-500"></i> Sports</h3>
        <p class="text-xs text-slate-500 mt-1">Switch primary, add secondary, see per-sport scores.</p>
        <form id="frm-sport" class="grid gap-2 mt-3">
          <label class="text-xs font-semibold">Primary sport
            <div class="grid grid-cols-2 gap-2 mt-1">
              <select name="sport" class="input" id="ps">${Object.entries(sportsCat).map(([id, s]) => `<option value="${id}" ${id === p.sport ? 'selected' : ''}>${escapeHtml(s.label)}</option>`).join('')}</select>
              <select name="sub_sport" class="input" id="pss"></select>
            </div>
          </label>
          <label class="text-xs font-semibold">Secondary sport (optional)
            <div class="grid grid-cols-2 gap-2 mt-1">
              <select name="secondary_sport" class="input" id="ss"><option value="">None</option>${Object.entries(sportsCat).map(([id, s]) => `<option value="${id}" ${id === p.secondary_sport ? 'selected' : ''}>${escapeHtml(s.label)}</option>`).join('')}</select>
              <select name="secondary_sub_sport" class="input" id="sss"></select>
            </div>
          </label>
          <button class="btn-primary mt-1">Save sports</button>
        </form>
        ${sportScores.length ? `<div class="mt-3 grid grid-cols-${Math.min(sportScores.length, 3)} gap-2 text-center">${sportScores.map(s => `<div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">${prettySport(s.sport)}</p><p class="font-bold">${s.score}</p><p class="text-[10px] text-slate-400">${escapeHtml(s.level)}</p></div>`).join('')}</div>` : ''}
      </div>

      <div class="glass-card p-4">
        <h3 class="font-bold flex items-center gap-2"><i class="fa-solid fa-id-badge text-purple-500"></i> Public profile</h3>
        <p class="text-xs text-slate-500 mt-1">Share <code>/u/${escapeHtml(State.user.username)}</code> publicly.</p>
        <label class="flex items-center gap-2 mt-2"><input type="checkbox" id="pub" ${p.public_profile ? 'checked' : ''}> <span class="text-sm">Make my profile public</span></label>
        <a href="/u/${escapeHtml(State.user.username)}" target="_blank" class="btn-secondary text-sm mt-2 inline-block">Open my page <i class="fa-solid fa-up-right-from-square text-xs"></i></a>
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${links.map(([h, i, t, d]) => `<a href="${h}" class="glass-card p-3 flex gap-3 items-center hover:shadow-md transition"><i class="fa-solid ${i} text-pink-500 text-lg"></i><div><p class="font-semibold">${t}</p><p class="text-[11px] text-slate-500">${d}</p></div></a>`).join('')}
      </div>
    </div>`;

  function fillSubs(selSport, selSub, current) {
    const cat = sportsCat[selSport.value]; const subs = cat?.sub_sports || [];
    selSub.innerHTML = subs.map(s => `<option value="${s.id}" ${s.id === current ? 'selected' : ''}>${escapeHtml(s.label)}</option>`).join('') || `<option value="">—</option>`;
  }
  fillSubs($('#ps'), $('#pss'), p.sub_sport);
  fillSubs($('#ss'), $('#sss'), p.secondary_sub_sport);
  $('#ps').addEventListener('change', () => fillSubs($('#ps'), $('#pss'), null));
  $('#ss').addEventListener('change', () => fillSubs($('#ss'), $('#sss'), null));

  $('#frm-sport').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    try {
      if (f.sport && f.sport !== p.sport) await api.post('/api/profile/switch-sport', { sport: f.sport, sub_sport: f.sub_sport });
      else if (f.sub_sport && f.sub_sport !== p.sub_sport) await api.post('/api/profile/switch-sport', { sport: p.sport, sub_sport: f.sub_sport });
      await api.post('/api/profile/secondary-sport', { sport: f.secondary_sport || null, sub_sport: f.secondary_sub_sport || null });
      await api.post('/api/badges/recompute', {});
      toast('Sports updated'); render_profile(root);
    } catch (er) { toast(er.message, 'error'); }
  });
  $('#pub').addEventListener('change', async () => {
    const pubCheckbox = $('#pub');
    try { await api.post('/api/profile/public-toggle', { enabled: pubCheckbox.checked }); toast(pubCheckbox.checked ? 'Profile is now public' : 'Profile is now private'); }
    catch (e) { toast(e.message, 'error'); pubCheckbox.checked = !pubCheckbox.checked; }
  });
  $('#logout').addEventListener('click', async () => { await api.post('/api/auth/logout'); location.href = '/'; });
}

// ===================== BADGES =====================
async function render_badges(root) {
  $('#header-title') && ($('#header-title').textContent = 'Badges & Score');
  const [b, s] = await Promise.all([api.get('/api/badges/'), api.get('/api/badges/score')]);
  const o = s.overall || { score: 0, consistency: 0, milestones: 0, improvement: 0, events: 0 };
  const earned = new Set((b.badges || []).map(x => x.code || x.badge_key || x.title));

  // All available badges definition
  const ALL_BADGES = [
    // ── Streaks ──
    { key: 'streak_3',   cat: 'Streaks',     icon: 'fa-fire',           color: 'from-orange-400 to-red-400',    title: '3-Day Streak',    desc: 'Train 3 days in a row' },
    { key: 'streak_7',   cat: 'Streaks',     icon: 'fa-fire-flame-curved', color: 'from-orange-500 to-red-500', title: '7-Day Streak',    desc: 'Train 7 days in a row' },
    { key: 'streak_14',  cat: 'Streaks',     icon: 'fa-bolt',           color: 'from-yellow-400 to-orange-500', title: '14-Day Streak',   desc: 'Two weeks of consistency' },
    { key: 'streak_30',  cat: 'Streaks',     icon: 'fa-bolt-lightning', color: 'from-amber-400 to-orange-600',  title: '30-Day Streak',   desc: 'A full month of training' },
    { key: 'streak_60',  cat: 'Streaks',     icon: 'fa-star',           color: 'from-yellow-400 to-amber-500',  title: '60-Day Streak',   desc: 'Two months strong' },
    { key: 'streak_100', cat: 'Streaks',     icon: 'fa-crown',          color: 'from-yellow-500 to-amber-600',  title: '100-Day Legend',  desc: '100 consecutive days' },
    // ── Milestones ──
    { key: 'first_steps',   cat: 'Milestones',  icon: 'fa-shoe-prints',    color: 'from-emerald-400 to-teal-500',  title: 'First Step',    desc: 'Complete your first activity' },
    { key: 'first_run',     cat: 'Milestones',  icon: 'fa-person-running', color: 'from-emerald-500 to-green-600', title: 'First Run',     desc: 'Log your first run' },
    { key: 'first_5k',      cat: 'Milestones',  icon: 'fa-road',           color: 'from-teal-400 to-emerald-500',  title: 'First 5K',     desc: 'Run 5 kilometres' },
    { key: 'first_10k',     cat: 'Milestones',  icon: 'fa-route',          color: 'from-teal-500 to-cyan-500',     title: 'First 10K',    desc: 'Run 10 kilometres' },
    { key: 'half_marathon', cat: 'Milestones',  icon: 'fa-flag-checkered', color: 'from-cyan-500 to-blue-500',     title: 'Half Marathon', desc: 'Complete 21.1 km' },
    { key: 'marathon',      cat: 'Milestones',  icon: 'fa-trophy',         color: 'from-blue-500 to-indigo-600',   title: 'Marathon',     desc: 'Complete 42.2 km' },
    { key: 'century_km',    cat: 'Milestones',  icon: 'fa-earth-asia',     color: 'from-indigo-500 to-purple-600', title: '100 km Total', desc: 'Log 100 km lifetime' },
    // ── Improvement ──
    { key: 'pace_plus_10',  cat: 'Improvement', icon: 'fa-gauge-high',     color: 'from-pink-400 to-rose-500',     title: 'Speed Demon',  desc: '10% pace improvement' },
    { key: 'pb_run',        cat: 'Improvement', icon: 'fa-stopwatch',      color: 'from-rose-400 to-pink-600',     title: 'Personal Best', desc: 'Set a new personal record' },
    { key: 'early_bird',    cat: 'Improvement', icon: 'fa-sun',            color: 'from-yellow-300 to-orange-400', title: 'Early Bird',   desc: 'Log 5 sessions before 7 AM' },
    { key: 'night_owl',  cat: 'Improvement', icon: 'fa-moon',           color: 'from-indigo-400 to-violet-500', title: 'Night Owl',       desc: 'Log 5 sessions after 8 PM' },
    // ── Community ──
    { key: 'first_buddy',   cat: 'Community', icon: 'fa-handshake',     color: 'from-sky-400 to-blue-500',      title: 'First Buddy',     desc: 'Connect with a training buddy' },
    { key: 'challenge_win', cat: 'Community', icon: 'fa-flag',          color: 'from-violet-400 to-purple-500', title: 'Challenge Won',   desc: 'Win a group challenge' },
    { key: 'event_goal',    cat: 'Community', icon: 'fa-calendar-check',color: 'from-fuchsia-400 to-pink-500',  title: 'Event Setter',    desc: 'Set an event as your goal' },
    { key: 'coach_session', cat: 'Community', icon: 'fa-user-tie',      color: 'from-slate-500 to-slate-700',   title: 'Coached',         desc: 'Complete a coach session' },
  ];

  const LEVELS = [
    { name: 'Rookie',       min: 0,   max: 100,  color: 'bg-slate-400' },
    { name: 'Amateur',      min: 100, max: 250,  color: 'bg-emerald-500' },
    { name: 'Intermediate', min: 250, max: 500,  color: 'bg-blue-500' },
    { name: 'Advanced',     min: 500, max: 750,  color: 'bg-purple-500' },
    { name: 'Elite',        min: 750, max: 1000, color: 'bg-gradient-to-r from-orange-500 to-pink-500' },
  ];
  const curLevel = LEVELS.find(l => o.score >= l.min && o.score < l.max) || LEVELS[LEVELS.length - 1];
  const nextLevel = LEVELS[LEVELS.indexOf(curLevel) + 1];
  const progress = nextLevel ? Math.round(((o.score - curLevel.min) / (nextLevel.min - curLevel.min)) * 100) : 100;

  const cats = [...new Set(ALL_BADGES.map(b => b.cat))];

  function badgeCard(badge) {
    const isEarned = earned.has(badge.key) || earned.has(badge.title);
    if (isEarned) {
      return `<div class="relative flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white shadow-sm border border-orange-100">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${badge.color} grid place-items-center text-white shadow-md">
          <i class="fa-solid ${badge.icon} text-lg"></i>
        </div>
        <p class="text-[11px] font-bold text-slate-800 text-center leading-tight">${badge.title}</p>
        <p class="text-[9px] text-slate-400 text-center leading-tight">${badge.desc}</p>
        <span class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 grid place-items-center shadow"><i class="fa-solid fa-check text-white text-[8px]"></i></span>
      </div>`;
    } else {
      return `<div class="relative flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-100 opacity-60">
        <div class="w-12 h-12 rounded-2xl bg-slate-200 grid place-items-center text-slate-400">
          <i class="fa-solid fa-lock text-lg"></i>
        </div>
        <p class="text-[11px] font-semibold text-slate-400 text-center leading-tight">${badge.title}</p>
        <p class="text-[9px] text-slate-300 text-center leading-tight">${badge.desc}</p>
      </div>`;
    }
  }

  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>

      <!-- Score card -->
      <div class="glass-card p-5">
        <div class="flex items-center gap-4">
          <div class="text-center">
            <p class="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Journey Score</p>
            <p class="text-4xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-pink-500">${o.score}</p>
          </div>
          <div class="flex-1">
            <div class="flex items-center justify-between mb-1">
              <span class="text-xs font-bold text-slate-700">${curLevel.name}</span>
              ${nextLevel ? `<span class="text-xs text-slate-400">${nextLevel.name} at ${nextLevel.min}</span>` : '<span class="text-xs text-amber-500 font-bold">MAX LEVEL</span>'}
            </div>
            <div class="h-3 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full rounded-full ${curLevel.color} transition-all" style="width:${progress}%"></div>
            </div>
            <p class="text-[10px] text-slate-400 mt-1">${progress}% to next level</p>
          </div>
        </div>
        <div class="grid grid-cols-4 gap-2 mt-4 text-center text-xs">
          <div class="bg-orange-50 rounded-xl p-2"><p class="text-slate-500">Consistency</p><p class="font-bold text-orange-600">${o.consistency}</p></div>
          <div class="bg-blue-50 rounded-xl p-2"><p class="text-slate-500">Milestones</p><p class="font-bold text-blue-600">${o.milestones}</p></div>
          <div class="bg-emerald-50 rounded-xl p-2"><p class="text-slate-500">Improvement</p><p class="font-bold text-emerald-600">${o.improvement}</p></div>
          <div class="bg-purple-50 rounded-xl p-2"><p class="text-slate-500">Events</p><p class="font-bold text-purple-600">${o.events}</p></div>
        </div>
      </div>

      <!-- Earned count -->
      <div class="flex items-center gap-2 px-1">
        <i class="fa-solid fa-medal text-amber-500"></i>
        <p class="font-bold text-sm">${earned.size} / ${ALL_BADGES.length} badges earned</p>
        <div class="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden ml-2">
          <div class="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full" style="width:${Math.round((earned.size/ALL_BADGES.length)*100)}%"></div>
        </div>
      </div>

      <!-- Badge categories -->
      ${cats.map(cat => `
        <div class="glass-card p-4">
          <h3 class="font-bold mb-3 flex items-center gap-2">
            <i class="fa-solid ${cat === 'Streaks' ? 'fa-fire text-orange-500' : cat === 'Milestones' ? 'fa-trophy text-amber-500' : cat === 'Improvement' ? 'fa-chart-line text-blue-500' : 'fa-people-group text-purple-500'}"></i>
            ${cat}
            <span class="ml-auto text-xs text-slate-400 font-normal">${ALL_BADGES.filter(b => b.cat === cat && (earned.has(b.key) || earned.has(b.title))).length}/${ALL_BADGES.filter(b => b.cat === cat).length}</span>
          </h3>
          <div class="grid grid-cols-3 gap-2">
            ${ALL_BADGES.filter(b => b.cat === cat).map(badgeCard).join('')}
          </div>
        </div>`).join('')}
    </div>`;
}

// ===================== REPORTS =====================
async function render_reports(root) {
  $('#header-title') && ($('#header-title').textContent = 'Reports');
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>
      <div class="flex gap-2">
        <button data-r="weekly"  class="btn-primary text-sm flex-1">Weekly</button>
        <button data-r="monthly" class="btn-secondary text-sm flex-1">Monthly</button>
        <button data-r="yearly"  class="btn-secondary text-sm flex-1">Yearly</button>
      </div>
      <div id="rep-host"></div>
    </div>`;

  // Draw a simple bar chart on a canvas element
  function drawBarChart(canvasId, labels, values, color, unit) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.offsetWidth * window.devicePixelRatio || 300;
    const H = canvas.height = 120 * window.devicePixelRatio || 120;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    const w = canvas.offsetWidth, h = 120;
    ctx.clearRect(0, 0, w, h);
    const max = Math.max(...values, 1);
    const pad = 8, barW = Math.max(4, (w - pad * 2) / values.length - 4);
    const gap = (w - pad * 2 - barW * values.length) / Math.max(values.length - 1, 1);
    values.forEach((v, i) => {
      const x = pad + i * (barW + gap);
      const barH = Math.max(2, ((v / max) * (h - 28)));
      const y = h - 18 - barH;
      // Bar
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, barW, barH, 3) : ctx.rect(x, y, barW, barH);
      ctx.fill();
      // Value label on top
      if (v > 0) {
        ctx.fillStyle = '#64748b';
        ctx.font = `${Math.max(8, 9 / window.devicePixelRatio)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(v % 1 === 0 ? v : v.toFixed(1), x + barW / 2, y - 2);
      }
      // X label
      ctx.fillStyle = '#94a3b8';
      ctx.font = `${Math.max(7, 8 / window.devicePixelRatio)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(labels[i] || '', x + barW / 2, h - 4);
    });
  }

  // Draw a donut/ring chart for macros
  function drawDonut(canvasId, slices) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const size = 80;
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2, cy = size / 2, r = 32, inner = 20;
    const total = slices.reduce((s, x) => s + x.val, 0) || 1;
    let angle = -Math.PI / 2;
    slices.forEach(s => {
      const sweep = (s.val / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, angle, angle + sweep);
      ctx.arc(cx, cy, inner, angle + sweep, angle, true);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      angle += sweep;
    });
  }

  async function load(kind) {
    const period = kind === 'weekly' ? 'week' : (kind === 'monthly' ? 'month' : 'year');
    const host = $('#rep-host');
    if (host) host.innerHTML = '<div class="skeleton h-32 rounded-2xl"></div>';
    let r;
    try { r = await api.get('/api/reports/summary?period=' + period); }
    catch(e) { if (host) host.innerHTML = '<p class="text-sm text-rose-500 p-4">Could not load report.</p>'; return; }

    const maxKm = Math.max(...(r.by_sport || []).map(s => s.km), 1);
    const adherePct = Math.min(100, r.adherence_pct || 0);

    if (!host) return;
    host.innerHTML = `
      <div class="grid gap-3">
        <!-- Key stats -->
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="bg-white rounded-2xl p-3 shadow-sm">
            <i class="fa-solid fa-dumbbell text-orange-400 text-lg"></i>
            <p class="font-extrabold text-xl mt-1">${r.sessions || 0}</p>
            <p class="text-[10px] text-slate-400">Sessions</p>
          </div>
          <div class="bg-white rounded-2xl p-3 shadow-sm">
            <i class="fa-solid fa-road text-blue-400 text-lg"></i>
            <p class="font-extrabold text-xl mt-1">${r.distance_km || 0}</p>
            <p class="text-[10px] text-slate-400">km</p>
          </div>
          <div class="bg-white rounded-2xl p-3 shadow-sm">
            <i class="fa-solid fa-clock text-emerald-400 text-lg"></i>
            <p class="font-extrabold text-xl mt-1">${r.minutes || 0}</p>
            <p class="text-[10px] text-slate-400">minutes</p>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="bg-white rounded-2xl p-3 shadow-sm">
            <i class="fa-solid fa-fire text-rose-400 text-lg"></i>
            <p class="font-extrabold text-xl mt-1">${r.calories || 0}</p>
            <p class="text-[10px] text-slate-400">kcal</p>
          </div>
          <div class="bg-white rounded-2xl p-3 shadow-sm">
            <i class="fa-solid fa-gauge text-purple-400 text-lg"></i>
            <p class="font-extrabold text-xl mt-1">${fmtPace(r.avg_pace_sec_per_km)}</p>
            <p class="text-[10px] text-slate-400">avg pace</p>
          </div>
          <div class="bg-white rounded-2xl p-3 shadow-sm">
            <i class="fa-solid fa-check-circle text-teal-400 text-lg"></i>
            <p class="font-extrabold text-xl mt-1">${adherePct}%</p>
            <p class="text-[10px] text-slate-400">adherence</p>
          </div>
        </div>

        <!-- Adherence ring -->
        <div class="glass-card p-4">
          <p class="font-bold text-sm mb-3">Plan adherence</p>
          <div class="flex items-center gap-4">
            <div class="relative w-20 h-20 flex-shrink-0">
              <svg viewBox="0 0 80 80" class="w-20 h-20 -rotate-90">
                <circle cx="40" cy="40" r="30" fill="none" stroke="#f1f5f9" stroke-width="10"/>
                <circle cx="40" cy="40" r="30" fill="none" stroke="${adherePct >= 70 ? '#22c55e' : adherePct >= 40 ? '#f97316' : '#ef4444'}" stroke-width="10"
                  stroke-dasharray="${Math.round(adherePct * 1.885)} 188.5" stroke-linecap="round"/>
              </svg>
              <div class="absolute inset-0 flex items-center justify-center">
                <span class="text-sm font-extrabold">${adherePct}%</span>
              </div>
            </div>
            <div class="flex-1">
              <p class="text-sm text-slate-600">${adherePct >= 80 ? 'Excellent consistency! Keep it up.' : adherePct >= 60 ? 'Good effort — try to hit 80%+.' : adherePct >= 40 ? 'Room to improve — aim for more sessions.' : 'Low adherence — let\'s rebuild the habit.'}</p>
              <div class="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-500">
                <span><i class="fa-solid fa-circle-check text-emerald-500"></i> ${Math.round((adherePct / 100) * (r.sessions || 0))} completed</span>
                <span><i class="fa-solid fa-circle-xmark text-rose-400"></i> ${Math.round(((100 - adherePct) / 100) * (r.sessions || 0))} missed</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Distance by sport bar chart -->
        ${(r.by_sport || []).length ? `
        <div class="glass-card p-4">
          <p class="font-bold text-sm mb-3">Distance by sport</p>
          <div class="grid gap-2">
            ${(r.by_sport || []).map(sp => `
              <div>
                <div class="flex justify-between text-xs mb-1">
                  <span class="font-medium text-slate-700">${prettySport(sp.sport)}</span>
                  <span class="text-slate-400">${sp.km} km</span>
                </div>
                <div class="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div class="h-full rounded-full bg-gradient-to-r from-orange-400 to-pink-500 transition-all" style="width:${Math.round((sp.km / maxKm) * 100)}%"></div>
                </div>
              </div>`).join('')}
          </div>
        </div>` : ''}

        <!-- Daily sessions chart (if daily_sessions available) -->
        ${(r.daily_sessions || r.weekly_sessions) ? `
        <div class="glass-card p-4">
          <p class="font-bold text-sm mb-2">Sessions over time</p>
          <canvas id="chart-sessions" class="w-full" style="height:120px"></canvas>
        </div>` : ''}

        <!-- AI suggestion -->
        <div class="rounded-2xl p-4 bg-gradient-to-r from-orange-50 to-pink-50 border border-orange-100">
          <div class="flex items-center gap-2 mb-1">
            <i class="fa-solid fa-robot text-orange-500"></i>
            <p class="text-xs font-bold text-orange-700">AI Coach Insight</p>
          </div>
          <p class="text-sm text-slate-700">${escapeHtml(r.suggestion || 'Keep training consistently to unlock insights.')}</p>
        </div>
      </div>`;

    // Draw sessions chart if data available
    const sessionData = r.daily_sessions || r.weekly_sessions;
    if (sessionData && Array.isArray(sessionData)) {
      setTimeout(() => {
        const labels = sessionData.map(d => d.label || d.day || '');
        const vals   = sessionData.map(d => d.count || d.sessions || 0);
        drawBarChart('chart-sessions', labels, vals, '#f97316', '');
      }, 50);
    }
  }

  root.querySelectorAll('[data-r]').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-r]').forEach(x => { x.classList.remove('btn-primary'); x.classList.add('btn-secondary'); });
      btn.classList.remove('btn-secondary'); btn.classList.add('btn-primary');
      load(btn.dataset.r);
    });
  });
  load('weekly');
}

// ===================== POSE =====================
// ---- TensorFlow.js MoveNet loader (loads once, cached in window.__tfPose) ----
// MoveNet Lightning: fast, accurate, 17 keypoints, runs on WebGL in-browser.
// Keypoint indices:
//  0=nose 1=left_eye 2=right_eye 3=left_ear 4=right_ear
//  5=left_shoulder 6=right_shoulder 7=left_elbow 8=right_elbow
//  9=left_wrist 10=right_wrist 11=left_hip 12=right_hip
//  13=left_knee 14=right_knee 15=left_ankle 16=right_ankle
async function loadTFPose() {
  if (window.__tfPose) return window.__tfPose;

  function loadScript(src) {
    return new Promise((res, rej) => {
      if (document.querySelector('script[src="' + src + '"]')) { res(); return; }
      const s = document.createElement('script');
      s.src = src; s.crossOrigin = 'anonymous';
      s.onload = res; s.onerror = () => rej(new Error('Failed to load: ' + src));
      document.head.appendChild(s);
    });
  }

  // Load full TF.js bundle first (includes core + converter + backends)
  await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.17.0/dist/tf.min.js');
  // Then load pose-detection (depends on tf.loadGraphModel from tfjs-converter)
  await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js');

  await window.tf.setBackend('webgl');
  await window.tf.ready();

  const detector = await window.poseDetection.createDetector(
    window.poseDetection.SupportedModels.MoveNet,
    { modelType: window.poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING }
  );

  window.__tfPose = detector;
  return detector;
}

// ---- Joint angle helper (works with MoveNet pixel-coordinate keypoints) ----
function jointAngle(a, b, c) {
  if (!a || !b || !c) return 180;
  const ba = { x: a.x - b.x, y: a.y - b.y };
  const bc = { x: c.x - b.x, y: c.y - b.y };
  const dot = ba.x * bc.x + ba.y * bc.y;
  const mag = Math.sqrt(ba.x * ba.x + ba.y * ba.y) * Math.sqrt(bc.x * bc.x + bc.y * bc.y);
  if (mag === 0) return 180;
  return Math.round(Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180 / Math.PI);
}

// ---- Per-activity biomechanical rules (MoveNet 17-keypoint indices) ----
// MoveNet returns PIXEL coordinates (x, y in px) and a confidence score (0-1).
// 5=L-shoulder 6=R-shoulder 7=L-elbow 8=R-elbow 9=L-wrist 10=R-wrist
// 11=L-hip 12=R-hip 13=L-knee 14=R-knee 15=L-ankle 16=R-ankle 0=nose
function checkPose(activity, kp, imgW, imgH) {
  const faults = [];
  const W = imgW || 640;
  const H = imgH || 480;

  // Confidence threshold — skip joint if not visible
  function vis(i) { return (kp[i]?.score || 0) >= 0.3; }

  // Angle at joint b between a-b-c (pixel coords, works fine for angles)
  function ang(ai, bi, ci) {
    if (!vis(ai) || !vis(bi) || !vis(ci)) return 180;
    return jointAngle(kp[ai], kp[bi], kp[ci]);
  }

  // Normalized x/y helpers (0-1 range) for distance-based checks
  function nx(i) { return (kp[i]?.x || 0) / W; }
  function ny(i) { return (kp[i]?.y || 0) / H; }

  if (activity === 'pushup') {
    const elbowL = ang(5, 7, 9);
    const elbowR = ang(6, 8, 10);
    const bodyL  = ang(5, 11, 13);
    const bodyR  = ang(6, 12, 14);
    if (elbowL < 75 || elbowR < 75)   faults.push({ joint: 'elbow', fault: 'Go lower — elbows should reach 90 degrees', severity: 'warn' });
    if (elbowL > 160 && elbowR > 160) faults.push({ joint: 'elbow', fault: 'Good — arms fully extended at top', severity: 'ok' });
    if (bodyL < 155 || bodyR < 155)   faults.push({ joint: 'back',  fault: 'Keep your back straight — hips are sagging', severity: 'error' });
    if (bodyL > 200 || bodyR > 200)   faults.push({ joint: 'hip',   fault: 'Lower your hips — body should be a straight line', severity: 'error' });
    // Elbow flare: compare elbow width vs shoulder width (normalized)
    if (vis(5) && vis(6) && vis(7) && vis(8)) {
      const ew = Math.abs(nx(7) - nx(8));
      const sw = Math.abs(nx(5) - nx(6));
      if (sw > 0.01 && ew > sw * 1.6) faults.push({ joint: 'elbow', fault: 'Tuck your elbows in — they are flaring out', severity: 'warn' });
    }
  }

  if (activity === 'squat') {
    const kneeL = ang(11, 13, 15);
    const kneeR = ang(12, 14, 16);
    const backL  = ang(5, 11, 13);
    const backR  = ang(6, 12, 14);
    if (kneeL > 110 || kneeR > 110) faults.push({ joint: 'knee', fault: 'Squat deeper — aim for 90 degree knee bend', severity: 'warn' });
    if (kneeL < 65  || kneeR < 65)  faults.push({ joint: 'knee', fault: 'Good depth — hold for a moment', severity: 'ok' });
    if (backL < 140 || backR < 140) faults.push({ joint: 'back', fault: 'Keep chest up — back is rounding forward', severity: 'error' });
    // Knee cave: knee x should be close to ankle x (normalized). Threshold 0.12 = 12% of frame width.
    if (vis(13) && vis(15)) {
      const kdL = Math.abs(nx(13) - nx(15));
      if (kdL > 0.12) faults.push({ joint: 'knee', fault: 'Left knee caving in — push it out over your toes', severity: 'error' });
    }
    if (vis(14) && vis(16)) {
      const kdR = Math.abs(nx(14) - nx(16));
      if (kdR > 0.12) faults.push({ joint: 'knee', fault: 'Right knee caving in — push it out over your toes', severity: 'error' });
    }
    // Heel lift: ankle y should be >= knee y (lower on screen = higher y value in image coords)
    if (vis(15) && vis(13) && ny(15) < ny(13) - 0.08)
      faults.push({ joint: 'ankle', fault: 'Keep heels on the ground', severity: 'warn' });
  }

  if (activity === 'situp') {
    const neckAng = ang(0, 5, 11);  // nose → L-shoulder → L-hip
    const hipAng  = ang(5, 11, 13); // L-shoulder → L-hip → L-knee
    const kneeL   = ang(11, 13, 15);
    const kneeR   = ang(12, 14, 16);
    if (neckAng < 30) faults.push({ joint: 'neck', fault: 'Do not pull your neck — use your core', severity: 'error' });
    if (hipAng > 80 && hipAng < 110) faults.push({ joint: 'hip', fault: 'Good hip flexion — keep going', severity: 'ok' });
    if (kneeL < 70 || kneeR < 70)    faults.push({ joint: 'knee', fault: 'Keep knees bent at 90 degrees', severity: 'warn' });
    if (hipAng < 30) faults.push({ joint: 'core', fault: 'Full crunch — lower back slowly', severity: 'ok' });
  }

  if (activity === 'treadmill') {
    const backL  = ang(5, 11, 13);
    const backR  = ang(6, 12, 14);
    const elbowL = ang(5, 7, 9);
    const elbowR = ang(6, 8, 10);
    if (backL < 165 || backR < 165) faults.push({ joint: 'back', fault: 'Stand taller — excessive forward lean', severity: 'warn' });
    if (backL < 145 || backR < 145) faults.push({ joint: 'back', fault: 'Serious forward lean — straighten your torso', severity: 'error' });
    if (elbowL > 120 || elbowR > 120) faults.push({ joint: 'arm', fault: 'Bend your arms at 90 degrees — do not swing wide', severity: 'warn' });
    // Head forward: compare normalized x of nose vs shoulder midpoint
    if (vis(0) && vis(5) && vis(6)) {
      const headFwd = Math.abs(nx(0) - (nx(5) + nx(6)) / 2);
      if (headFwd > 0.08) faults.push({ joint: 'head', fault: 'Look straight ahead — do not tilt your head', severity: 'warn' });
    }
  }

  return faults;
}

// ---- Draw MoveNet skeleton with green/red/orange coloring per joint ----
// MoveNet keypoints are in PIXEL coordinates — use x/y directly, no normalization needed.
function drawSkeleton(canvas, ctx, keypoints, faultJoints) {
  if (!keypoints || keypoints.length < 17) return;

  // MoveNet body connections (skip face landmarks 0-4 for cleaner look)
  const CONNECTIONS = [
    [5,6],                          // shoulders
    [5,7],[7,9],                    // left arm
    [6,8],[8,10],                   // right arm
    [5,11],[6,12],[11,12],          // torso
    [11,13],[13,15],                // left leg
    [12,14],[14,16]                 // right leg
  ];

  const JOINT_GROUPS = {
    elbow: [7,8,9,10], back: [5,6,11,12], hip: [11,12,13,14],
    knee:  [13,14,15,16], ankle: [15,16], arm: [7,8,9,10],
    neck:  [0,5,6], core: [5,6,11,12], head: [0,1,2,3,4]
  };

  const errorIdx = new Set();
  const warnIdx  = new Set();
  for (const f of faultJoints) {
    for (const i of (JOINT_GROUPS[f.joint] || [])) {
      if (f.severity === 'error') errorIdx.add(i);
      else if (f.severity === 'warn') warnIdx.add(i);
    }
  }

  // MoveNet gives pixel coords directly — no multiplication needed
  function ptx(kp) { return kp.x; }
  function pty(kp) { return kp.y; }

  function lineColor(a, b) {
    if (errorIdx.has(a) || errorIdx.has(b)) return '#ef4444'; // red
    if (warnIdx.has(a)  || warnIdx.has(b))  return '#f97316'; // orange
    return '#22c55e'; // green
  }
  function dotColor(i) {
    if (errorIdx.has(i)) return '#ef4444';
    if (warnIdx.has(i))  return '#f97316';
    return '#22c55e';
  }

  // Draw limb connections
  ctx.lineWidth = 4;
  for (const [ai, bi] of CONNECTIONS) {
    const a = keypoints[ai], b = keypoints[bi];
    if (!a || !b || (a.score||0) < 0.3 || (b.score||0) < 0.3) continue;
    ctx.strokeStyle = lineColor(ai, bi);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ptx(a), pty(a));
    ctx.lineTo(ptx(b), pty(b));
    ctx.stroke();
  }

  // Draw joint circles
  for (let i = 0; i < 17; i++) {
    const kp = keypoints[i];
    if (!kp || (kp.score||0) < 0.3) continue;
    // Outer white ring for visibility
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ptx(kp), pty(kp), 7, 0, Math.PI * 2); ctx.fill();
    // Colored inner dot
    ctx.fillStyle = dotColor(i);
    ctx.beginPath(); ctx.arc(ptx(kp), pty(kp), 5, 0, Math.PI * 2); ctx.fill();
  }
}

async function render_pose(root) {
  if (!root) return;
  $('#header-title') && ($('#header-title').textContent = 'Pose analysis');
  const ACTIVITIES = [
    { id: 'pushup',    label: 'Push-ups',  icon: 'fa-hand-fist',     tip: 'Place phone to the side so your full body is visible.' },
    { id: 'squat',     label: 'Squats',    icon: 'fa-person-falling', tip: 'Stand 1.5-2 m from phone. Full body must be in frame.' },
    { id: 'situp',     label: 'Sit-ups',   icon: 'fa-person-rays',    tip: 'Place phone to the side at hip height.' },
    { id: 'treadmill', label: 'Treadmill', icon: 'fa-person-running', tip: 'Place phone in front at chest height.' },
  ];

  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>
      <div class="glass-card p-4">
        <div class="flex items-center gap-2 mb-3">
          <i class="fa-solid fa-shield-halved text-emerald-600"></i>
          <p class="text-xs text-slate-500">All processing is in your browser. Only metadata is stored — never video.</p>
        </div>
        <p class="font-bold text-sm mb-2">Select activity</p>
        <div class="grid grid-cols-2 gap-2 mb-4" id="activity-grid">
          ${ACTIVITIES.map(a => `
            <button data-act="${a.id}" class="act-btn flex items-center gap-2 p-3 rounded-xl border-2 border-slate-200 bg-white hover:border-orange-400 transition text-left">
              <i class="fa-solid ${a.icon} text-orange-500 text-lg w-6 text-center"></i>
              <span class="font-semibold text-sm">${a.label}</span>
            </button>`).join('')}
        </div>
        <div id="act-tip" class="hidden text-xs text-slate-500 bg-orange-50 rounded-xl px-3 py-2 mb-3"></div>
        <button id="btn-start" class="btn-primary w-full hidden">
          <i class="fa-solid fa-circle text-red-400"></i> Start live analysis
        </button>
      </div>
      <div id="pose-host"></div>
      <div class="glass-card p-4">
        <h3 class="font-bold mb-2">Session history</h3>
        <div id="hist" class="grid gap-2"><p class="text-sm text-slate-400">Loading...</p></div>
      </div>
    </div>`;

  let selectedActivity = null;

  root.querySelectorAll('.act-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.act-btn').forEach(b => { b.classList.remove('border-orange-500', 'bg-orange-50'); b.classList.add('border-slate-200'); });
      btn.classList.add('border-orange-500', 'bg-orange-50'); btn.classList.remove('border-slate-200');
      selectedActivity = btn.dataset.act;
      const act = ACTIVITIES.find(a => a.id === selectedActivity);
      const tip = root.querySelector('#act-tip');
      if (tip) { tip.textContent = act.tip; tip.classList.remove('hidden'); }
      const bs = root.querySelector('#btn-start');
      if (bs) bs.classList.remove('hidden');
    });
  });

  const btnStart = root.querySelector('#btn-start');
  if (btnStart) btnStart.addEventListener('click', () => { if (selectedActivity) startLive(selectedActivity); });

  loadHist();

  async function loadHist() {
    const hist = root.querySelector('#hist');
    if (!hist) return;
    try {
      const j = await api.get('/api/pose');
      const actLabel = { pushup: 'Push-ups', squat: 'Squats', situp: 'Sit-ups', treadmill: 'Treadmill' };
      hist.innerHTML = (j.sessions || []).map(s => `
        <div class="bg-white rounded-xl p-3 flex items-center gap-3">
          <i class="fa-solid fa-person-walking text-pink-500 text-lg"></i>
          <div>
            <p class="font-semibold text-sm">${escapeHtml(actLabel[s.activity_type] || s.activity_type)} - ${s.rep_count || 0} reps</p>
            <p class="text-xs text-slate-500">${dayjs(s.created_at).format('DD MMM, HH:mm')} - score ${s.average_score || '0'}</p>
          </div>
          <span class="ml-auto chip">${(s.issues_json ? JSON.parse(s.issues_json) : []).length} faults</span>
        </div>`).join('') || '<p class="text-sm text-slate-500">No sessions yet.</p>';
    } catch(e) { const h2 = root.querySelector('#hist'); if (h2) h2.innerHTML = '<p class="text-sm text-slate-400">Could not load history.</p>'; }
  }

  async function startLive(activity) {
    const actLabel = { pushup: 'Push-ups', squat: 'Squats', situp: 'Sit-ups', treadmill: 'Treadmill' };
    const host = root.querySelector('#pose-host');
    if (!host) return;

    host.innerHTML = `
      <div class="glass-card p-3" id="pose-card">
        <div class="relative bg-slate-900 rounded-xl overflow-hidden" style="aspect-ratio:4/3">
          <video id="pose-vid" class="w-full h-full object-cover" autoplay playsinline muted></video>
          <canvas id="pose-cvs" class="absolute inset-0 w-full h-full"></canvas>
          <div class="absolute top-2 left-2 right-2 flex items-center gap-2 pointer-events-none">
            <span class="bg-black/60 text-white text-xs px-2 py-1 rounded-lg font-bold">${escapeHtml(actLabel[activity])}</span>
            <span id="pose-score-badge" class="bg-emerald-500 text-white text-xs px-2 py-1 rounded-lg font-bold ml-auto">Score: 100</span>
          </div>
          <div class="absolute bottom-2 left-2 right-2 text-center pointer-events-none">
            <span id="pose-feedback-text" class="bg-black/70 text-white text-xs px-3 py-1.5 rounded-xl font-semibold hidden"></span>
          </div>
        </div>
        <div class="mt-3 flex items-center gap-3">
          <div class="flex-1 grid grid-cols-3 gap-2 text-center">
            <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Reps</p><p id="rep-count" class="font-extrabold text-lg">0</p></div>
            <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Score</p><p id="live-score-num" class="font-extrabold text-lg text-emerald-600">100</p></div>
            <div class="bg-white rounded-xl p-2"><p class="text-[10px] text-slate-500">Faults</p><p id="fault-count" class="font-extrabold text-lg text-rose-500">0</p></div>
          </div>
          <button id="stop-pose" class="btn-danger px-4 py-3 rounded-xl"><i class="fa-solid fa-stop"></i> Stop</button>
        </div>
        <div id="mp-loading" class="mt-2 text-xs text-slate-500 text-center">
          <i class="fa-solid fa-spinner fa-spin"></i> Loading TensorFlow MoveNet model (first time ~5s)...
        </div>
        <div id="fault-log" class="mt-3 grid gap-1 max-h-32 overflow-y-auto"></div>
      </div>`;

    const vid = host.querySelector('#pose-vid');
    const cvs = host.querySelector('#pose-cvs');
    const ctx = cvs.getContext('2d');

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    } catch(e) {
      toast('Camera permission needed', 'error');
      host.innerHTML = '<p class="text-sm text-rose-500 p-4">Camera access denied. Please allow camera and try again.</p>';
      return;
    }
    vid.srcObject = stream;
    await new Promise(res => { vid.onloadedmetadata = res; });
    vid.play();

    let detector;
    try {
      detector = await loadTFPose();
    } catch(e) {
      toast('Failed to load pose model: ' + e.message, 'error');
      stream.getTracks().forEach(t => t.stop());
      host.innerHTML = '<p class="text-sm text-rose-500 p-4">Could not load pose model. Check your internet connection and try again.</p>';
      return;
    }
    const mpLoad = host.querySelector('#mp-loading');
    if (mpLoad) mpLoad.remove();

    let stopped = false, score = 100, repCount = 0, faultCount = 0;
    const faults = [], start = Date.now();
    let lastSpeak = 0, lastFeedbackText = '', repPhase = 'up';
    const q = sel => host.querySelector(sel);

    const speak = (text) => {
      const now = Date.now();
      if (now - lastSpeak < 3000 || text === lastFeedbackText) return;
      lastSpeak = now; lastFeedbackText = text;
      try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.1; speechSynthesis.speak(u); } catch {}
      const fb = q('#pose-feedback-text');
      if (fb) { fb.textContent = text; fb.classList.remove('hidden'); clearTimeout(fb._t); fb._t = setTimeout(() => { if (fb) fb.classList.add('hidden'); }, 2800); }
    };

    function countRep(kp) {
      let angle = 180;
      if (activity === 'squat')  angle = jointAngle(kp[11], kp[13], kp[15]);
      if (activity === 'pushup') angle = jointAngle(kp[5],  kp[7],  kp[9]);
      if (activity === 'situp')  angle = jointAngle(kp[5],  kp[11], kp[13]);
      if (activity === 'treadmill') return;
      if (repPhase === 'up' && angle < 100) { repPhase = 'down'; }
      else if (repPhase === 'down' && angle > 150) { repPhase = 'up'; repCount++; const rc = q('#rep-count'); if (rc) rc.textContent = repCount; }
    }

    async function loop() {
      if (stopped) return;
      if (vid.readyState >= 2) {
        try {
          const poses = await detector.estimatePoses(vid, { flipHorizontal: false });
          if (!stopped && poses && poses[0] && poses[0].keypoints) {
            const kp = poses[0].keypoints;
            cvs.width = vid.videoWidth || 640; cvs.height = vid.videoHeight || 480;
            ctx.clearRect(0, 0, cvs.width, cvs.height);
            const frameFaults = checkPose(activity, kp, cvs.width, cvs.height);
            const errorFaults = frameFaults.filter(f => f.severity === 'error');
            const warnFaults  = frameFaults.filter(f => f.severity === 'warn');
            const okFaults    = frameFaults.filter(f => f.severity === 'ok');
            if (errorFaults.length > 0)     score = Math.max(30, score - 1.5);
            else if (warnFaults.length > 0) score = Math.max(50, score - 0.4);
            else                             score = Math.min(100, score + 0.5);
            drawSkeleton(cvs, ctx, kp, frameFaults.filter(f => f.severity !== 'ok'));
            const sc = Math.round(score);
            const sn = q('#live-score-num'), sb = q('#pose-score-badge');
            const scoreColor = score > 70 ? 'text-emerald-600' : score > 50 ? 'text-orange-500' : 'text-rose-500';
            const badgeColor = score > 70 ? 'bg-emerald-500' : score > 50 ? 'bg-orange-500' : 'bg-rose-500';
            if (sn) { sn.textContent = sc; sn.className = 'font-extrabold text-lg ' + scoreColor; }
            if (sb) { sb.textContent = 'Score: ' + sc; sb.className = 'text-white text-xs px-2 py-1 rounded-lg font-bold ml-auto ' + badgeColor; }
            if (errorFaults.length > 0) {
              const f = errorFaults[0]; speak(f.fault); faultCount++;
              const fc = q('#fault-count'); if (fc) fc.textContent = faultCount;
              const at = Math.round((Date.now() - start) / 1000);
              faults.push({ fault: f.fault, at_sec: at, severity: f.severity });
              const log = q('#fault-log');
              if (log) { const item = document.createElement('div'); item.className = 'text-xs bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 flex items-center gap-2'; item.innerHTML = '<i class="fa-solid fa-circle-exclamation text-rose-500"></i><span>' + escapeHtml(f.fault) + '</span><span class="ml-auto text-slate-400">' + at + 's</span>'; log.prepend(item); }
            } else if (okFaults.length > 0) { speak(okFaults[0].fault); }
            countRep(kp);
          }
        } catch(e) { /* skip frame */ }
      }
      if (!stopped) requestAnimationFrame(loop);
    }
    loop();

    const stopBtn = q('#stop-pose');
    if (stopBtn) stopBtn.addEventListener('click', async () => {
      stopped = true;
      try { speechSynthesis.cancel(); } catch {}
      stream.getTracks().forEach(t => t.stop());
      try {
        await api.post('/api/pose', { activity_type: activity, rep_count: repCount, average_score: Math.round(score), issues: faults });
        toast('Session saved'); loadHist();
      } catch(e) { toast('Could not save session', 'error'); }
      if (host) host.innerHTML = `
        <div class="glass-card p-4">
          <h3 class="font-bold mb-3">Session complete</h3>
          <div class="grid grid-cols-3 gap-3 text-center mb-3">
            <div class="bg-white rounded-xl p-3"><p class="text-xs text-slate-500">Reps</p><p class="font-extrabold text-xl">${repCount}</p></div>
            <div class="bg-white rounded-xl p-3"><p class="text-xs text-slate-500">Score</p><p class="font-extrabold text-xl ${score > 70 ? 'text-emerald-600' : 'text-orange-500'}">${Math.round(score)}</p></div>
            <div class="bg-white rounded-xl p-3"><p class="text-xs text-slate-500">Faults</p><p class="font-extrabold text-xl text-rose-500">${faultCount}</p></div>
          </div>
          ${faults.length ? '<div class="grid gap-1">' + faults.slice(0,8).map(f => '<div class="text-xs bg-rose-50 border border-rose-100 rounded-lg px-2 py-1 flex gap-2"><i class="fa-solid fa-circle-exclamation text-rose-400 mt-0.5"></i><span>' + escapeHtml(f.fault) + '</span><span class="ml-auto text-slate-400">' + f.at_sec + 's</span></div>').join('') + '</div>' : '<p class="text-sm text-emerald-600 font-semibold"><i class="fa-solid fa-check-circle"></i> Great form - no major faults!</p>'}
          <button class="btn-primary mt-4 w-full" onclick="location.hash=\'/pose\'">New session</button>
        </div>`;
    });
  }
}

// ===================== DIET =====================
async function render_diet(root) {
  $('#header-title') && ($('#header-title').textContent = 'Diet & water');
  const [d, t] = await Promise.all([
    api.get('/api/plan/diet/active').catch(() => ({ diet: null })),
    api.get('/api/plan/diet/today').catch(() => ({ log: null }))
  ]);
  const diet = d.diet;

  // Meal icons
  const MEAL_ICONS = {
    breakfast: { icon: 'fa-sun', color: 'from-yellow-400 to-orange-400', label: 'Breakfast' },
    lunch: { icon: 'fa-bowl-food', color: 'from-emerald-400 to-teal-500', label: 'Lunch' },
    pre_training_snack: { icon: 'fa-apple-whole', color: 'from-red-400 to-rose-500', label: 'Pre-Training Snack' },
    dinner: { icon: 'fa-moon', color: 'from-indigo-400 to-purple-500', label: 'Dinner' },
    snack: { icon: 'fa-cookie-bite', color: 'from-amber-400 to-yellow-500', label: 'Snack' },
    post_training: { icon: 'fa-dumbbell', color: 'from-blue-400 to-cyan-500', label: 'Post-Training' },
  };

  // Safely render a meal item — handles both strings and objects
  function renderMealItem(item) {
    if (!item) return '';
    if (typeof item === 'string') return `<li class="flex items-start gap-2"><i class="fa-solid fa-circle-dot text-orange-300 mt-1 text-[8px]"></i><span>${escapeHtml(item)}</span></li>`;
    // Object: try common keys
    const name = item.name || item.food || item.item || item.meal || item.description || JSON.stringify(item);
    const qty  = item.quantity || item.amount || item.serving || '';
    const kcal = item.calories || item.kcal || '';
    return `<li class="flex items-start gap-2">
      <i class="fa-solid fa-circle-dot text-orange-300 mt-1 text-[8px]"></i>
      <span class="flex-1">${escapeHtml(String(name))}${qty ? ` <span class="text-slate-400 text-[10px]">(${escapeHtml(String(qty))})</span>` : ''}${kcal ? ` <span class="text-orange-400 text-[10px] font-semibold">${escapeHtml(String(kcal))} kcal</span>` : ''}</span>
    </li>`;
  }

  // Macro bar helper
  function macroBar(val, max, color) {
    const pct = Math.min(100, Math.round((val / Math.max(max, 1)) * 100));
    return `<div class="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1"><div class="h-full rounded-full ${color}" style="width:${pct}%"></div></div>`;
  }

  const totalMacros = diet ? (diet.macros?.protein_g || 0) + (diet.macros?.carbs_g || 0) + (diet.macros?.fat_g || 0) : 1;
  const waterTarget = diet?.macros?.water_l ? diet.macros.water_l * 1000 : 3000;
  const waterLogged = t.log?.water_ml || 0;
  const waterPct = Math.min(100, Math.round((waterLogged / waterTarget) * 100));

  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>

      ${diet ? `
      <!-- Macro overview card -->
      <div class="glass-card p-4">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-bold">Daily nutrition plan</h3>
          <button id="regen" class="btn-secondary text-xs px-3 py-1.5"><i class="fa-solid fa-rotate"></i> Regenerate</button>
        </div>
        <!-- Kcal big number -->
        <div class="text-center mb-4">
          <p class="text-3xl font-extrabold text-slate-900">${diet.daily_kcal || 0} <span class="text-base font-normal text-slate-400">kcal / day</span></p>
        </div>
        <!-- Macro bars -->
        <div class="grid gap-3">
          <div>
            <div class="flex justify-between text-xs"><span class="font-semibold text-blue-600">Protein</span><span class="text-slate-500">${diet.macros?.protein_g || 0}g</span></div>
            ${macroBar(diet.macros?.protein_g || 0, totalMacros, 'bg-blue-500')}
          </div>
          <div>
            <div class="flex justify-between text-xs"><span class="font-semibold text-orange-500">Carbs</span><span class="text-slate-500">${diet.macros?.carbs_g || 0}g</span></div>
            ${macroBar(diet.macros?.carbs_g || 0, totalMacros, 'bg-orange-400')}
          </div>
          <div>
            <div class="flex justify-between text-xs"><span class="font-semibold text-yellow-600">Fat</span><span class="text-slate-500">${diet.macros?.fat_g || 0}g</span></div>
            ${macroBar(diet.macros?.fat_g || 0, totalMacros, 'bg-yellow-400')}
          </div>
          <div>
            <div class="flex justify-between text-xs"><span class="font-semibold text-cyan-600">Water</span><span class="text-slate-500">${diet.macros?.water_l || 3}L</span></div>
            ${macroBar(diet.macros?.water_l || 3, 5, 'bg-cyan-400')}
          </div>
        </div>
        ${diet.notes ? `<p class="text-xs text-slate-500 mt-3 leading-relaxed">${escapeHtml(diet.notes)}</p>` : ''}
      </div>

      <!-- Meal cards -->
      ${Object.entries(diet.meals || {}).map(([key, items]) => {
        const meta = MEAL_ICONS[key] || { icon: 'fa-utensils', color: 'from-slate-400 to-slate-500', label: key.replace(/_/g, ' ') };
        const arr = Array.isArray(items) ? items : (items ? [items] : []);
        return `
        <div class="glass-card p-4">
          <div class="flex items-center gap-3 mb-3">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br ${meta.color} grid place-items-center text-white shadow-sm">
              <i class="fa-solid ${meta.icon}"></i>
            </div>
            <h3 class="font-bold capitalize">${meta.label}</h3>
            <span class="ml-auto text-xs text-slate-400">${arr.length} item${arr.length !== 1 ? 's' : ''}</span>
          </div>
          <ul class="grid gap-1.5 text-sm text-slate-700">
            ${arr.map(renderMealItem).join('') || '<li class="text-slate-400 text-xs">No items</li>'}
          </ul>
        </div>`;
      }).join('')}
      ` : `
      <div class="glass-card p-6 text-center">
        <i class="fa-solid fa-utensils text-3xl text-slate-300 mb-3"></i>
        <p class="font-semibold text-slate-600">No diet plan yet</p>
        <p class="text-sm text-slate-400 mt-1">Generate a personalised Indian-friendly plan</p>
        <button id="regen" class="btn-primary mt-4">Generate my plan</button>
      </div>`}

      <!-- Today's log -->
      <div class="glass-card p-4">
        <h3 class="font-bold mb-3 flex items-center gap-2"><i class="fa-solid fa-droplet text-cyan-500"></i> Today's log</h3>

        <!-- Water tracker -->
        <div class="mb-4">
          <div class="flex justify-between text-xs mb-1">
            <span class="font-semibold text-cyan-600">Water intake</span>
            <span class="text-slate-500">${waterLogged} / ${waterTarget} ml</span>
          </div>
          <div class="h-3 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all" style="width:${waterPct}%"></div>
          </div>
          <div class="flex gap-2 mt-2">
            ${[250, 500, 750].map(ml => `<button class="water-add text-xs bg-cyan-50 border border-cyan-200 rounded-lg px-2 py-1 hover:bg-cyan-100" data-ml="${ml}">+${ml}ml</button>`).join('')}
          </div>
        </div>

        <form id="frm-log" class="grid gap-3">
          <label class="text-xs font-semibold text-slate-600">
            Water (ml)
            <input class="input mt-1" type="number" name="water_ml" value="${waterLogged}" min="0" max="10000">
          </label>
          <label class="text-xs font-semibold text-slate-600">
            Meal adherence (%)
            <div class="flex items-center gap-2 mt-1">
              <input class="flex-1" type="range" name="adherence_pct" min="0" max="100" value="${t.log?.adherence_pct || 0}" id="adh-range">
              <span id="adh-val" class="text-sm font-bold text-orange-500 w-10 text-right">${t.log?.adherence_pct || 0}%</span>
            </div>
          </label>
          <label class="text-xs font-semibold text-slate-600">
            Notes
            <input class="input mt-1" name="notes" placeholder="How did you eat today?" value="${escapeHtml(t.log?.notes || '')}">
          </label>
          <button class="btn-primary">Save log</button>
        </form>
      </div>
    </div>`;

  // Regen button
  const regenBtn = root.querySelector('#regen');
  if (regenBtn) regenBtn.addEventListener('click', async () => {
    regenBtn.disabled = true; regenBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating...';
    try { await api.post('/api/plan/diet/generate', {}); toast('Diet plan generated!'); render_diet(root); }
    catch(e) { toast(e.message, 'error'); regenBtn.disabled = false; regenBtn.innerHTML = '<i class="fa-solid fa-rotate"></i> Regenerate'; }
  });

  // Water quick-add buttons
  root.querySelectorAll('.water-add').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = root.querySelector('input[name="water_ml"]');
      if (inp) inp.value = Math.min(10000, (parseInt(inp.value) || 0) + parseInt(btn.dataset.ml));
    });
  });

  // Adherence range live label
  const adhRange = root.querySelector('#adh-range');
  const adhVal   = root.querySelector('#adh-val');
  if (adhRange && adhVal) adhRange.addEventListener('input', () => { adhVal.textContent = adhRange.value + '%'; });

  // Log form submit
  const logForm = root.querySelector('#frm-log');
  if (logForm) logForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    try {
      await api.post('/api/plan/diet/log', { water_ml: Number(f.water_ml), adherence_pct: Number(f.adherence_pct), notes: f.notes });
      toast('Log saved!');
    } catch(er) { toast(er.message, 'error'); }
  });
}

// ===================== NEWS =====================
async function render_news(root) {
  $('#header-title') && ($('#header-title').textContent = 'Latest Sports News');
  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <div class="flex items-center justify-between">
        <a href="#/profile" class="text-sm text-orange-600 font-semibold flex items-center gap-1"><i class="fa-solid fa-arrow-left"></i> Back</a>
        <button id="refresh" class="btn-secondary text-xs py-1.5"><i class="fa-solid fa-rotate mr-1"></i> Refresh News</button>
      </div>
      <div id="news-list" class="grid gap-4"></div>
    </div>`;
  async function load() {
    const j = await api.get('/api/news/?limit=20');
    const host = $('#news-list');
    host.innerHTML = (j.items || []).map(n => `
      <div class="bg-white rounded-2xl shadow-sm border border-orange-100 overflow-hidden fade-in">
        <div class="p-4">
          <div class="flex items-center gap-2 mb-2">
            <span class="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-700 text-[10px] font-bold uppercase tracking-wider">${escapeHtml(n.source || 'News')}</span>
            <span class="text-[10px] text-slate-400 font-medium">${n.published_at ? dayjs(n.published_at).format('DD MMM, HH:mm') : ''}</span>
            ${n.is_ai_generated ? '<span class="ml-auto flex items-center gap-1 text-[10px] font-bold text-pink-500 uppercase tracking-tighter"><i class="fa-solid fa-wand-magic-sparkles"></i> AI Summary</span>' : ''}
          </div>
          <h3 class="font-bold text-slate-900 leading-snug">${escapeHtml(n.title)}</h3>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed line-clamp-3">${escapeHtml(n.summary || '')}</p>
          <div class="mt-4 flex items-center justify-between">
            ${n.source_url ? `<a href="${escapeHtml(n.source_url)}" target="_blank" class="text-xs font-bold text-orange-600 flex items-center gap-1 hover:underline">Read Source <i class="fa-solid fa-up-right-from-square text-[10px]"></i></a>` : '<div></div>'}
            ${!n.is_ai_generated ? `<button class="text-xs font-bold text-pink-600 flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pink-50 hover:bg-pink-100 transition" data-sum="${n.id}"><i class="fa-solid fa-sparkles"></i> AI Summarize</button>` : ''}
          </div>
        </div>
      </div>`).join('') || `
        <div class="glass-card p-8 text-center">
          <div class="w-12 h-12 bg-slate-100 rounded-full grid place-items-center mx-auto mb-3"><i class="fa-solid fa-newspaper text-slate-400"></i></div>
          <p class="text-slate-500 text-sm font-medium">No news found yet.</p>
          <button class="btn-primary mt-4 py-2" id="refresh-empty">Refresh news feed</button>
        </div>`;
    
    $$('#news-list [data-sum]').forEach(b => b.addEventListener('click', async () => {
      const originalText = b.innerHTML;
      b.disabled = true;
      b.innerHTML = '<i class="fa-solid fa-circle-notch animate-spin"></i> Summarizing...';
      try { 
        await api.post(`/api/news/${b.dataset.sum}/summarize`, {}); 
        toast('AI summary generated!'); 
        load(); 
      } catch (e) { 
        toast(e.message, 'error'); 
        b.disabled = false;
        b.innerHTML = originalText;
      }
    }));
    $('#refresh-empty')?.addEventListener('click', () => $('#refresh').click());
  }
  $('#refresh').addEventListener('click', async () => { 
    const btn = $('#refresh');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-sparkles animate-pulse text-pink-500"></i> AI Scanning...';
    
    // Show AI fetching state
    const host = $('#news-list');
    host.innerHTML = `
      <div class="relative py-12 text-center overflow-hidden glass-card">
        <div class="absolute inset-0 bg-gradient-to-b from-orange-50/0 via-orange-100/30 to-orange-50/0 animate-scan"></div>
        <i class="fa-solid fa-wand-magic-sparkles text-4xl text-orange-400 mb-3 animate-bounce"></i>
        <p class="text-sm font-bold text-slate-800">Kreeda AI is fetching the latest sports news...</p>
        <p class="text-xs text-slate-500 mt-1">Scanning official feeds for updates...</p>
      </div>
      <div class="skeleton h-32 mt-4"></div>
      <div class="skeleton h-32"></div>`;

    try { 
      const r = await api.post('/api/news/refresh', {}); 
      toast(`+${r.inserted} new articles found!`); 
      await load(); 
    } catch (e) { 
      toast(e.message, 'error'); 
      await load(); 
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });
  load();
}

// ===================== LEADERBOARDS =====================
async function render_leaderboards(root) {
  if (!root) return;
  $('#header-title') && ($('#header-title').textContent = 'Leaderboards');

  const SPORTS = [
    { value: '', label: 'All sports' },
    { value: 'athletics', label: 'Athletics' },
    { value: 'badminton', label: 'Badminton' },
    { value: 'table_tennis', label: 'Table Tennis' },
  ];

  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>

      <!-- Tab switcher -->
      <div class="flex gap-2 bg-slate-100 rounded-2xl p-1">
        <button data-tab="global" class="lb-tab flex-1 py-2 rounded-xl text-sm font-semibold bg-white shadow-sm text-slate-900">
          <i class="fa-solid fa-globe text-orange-500"></i> Global
        </button>
        <button data-tab="friends" class="lb-tab flex-1 py-2 rounded-xl text-sm font-semibold text-slate-500">
          <i class="fa-solid fa-people-group text-blue-500"></i> Friends
        </button>
      </div>

      <!-- Filters -->
      <div class="flex gap-2">
        <select id="lb-sport" class="input flex-1 text-sm">
          ${SPORTS.map(s => `<option value="${s.value}">${s.label}</option>`).join('')}
        </select>
      </div>

      <!-- Board -->
      <div id="lb-board" class="grid gap-2">
        <div class="skeleton h-16 rounded-2xl"></div>
        <div class="skeleton h-16 rounded-2xl"></div>
        <div class="skeleton h-16 rounded-2xl"></div>
      </div>

      <!-- My position hint -->
      <div id="lb-me" class="hidden glass-card p-3 flex items-center gap-3 border-2 border-orange-200">
        <i class="fa-solid fa-location-dot text-orange-500"></i>
        <p class="text-sm font-semibold" id="lb-me-text"></p>
      </div>
    </div>`;

  let activeTab = 'global';

  // Tab switching
  root.querySelectorAll('.lb-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.lb-tab').forEach(b => {
        b.classList.remove('bg-white', 'shadow-sm', 'text-slate-900');
        b.classList.add('text-slate-500');
      });
      btn.classList.add('bg-white', 'shadow-sm', 'text-slate-900');
      btn.classList.remove('text-slate-500');
      activeTab = btn.dataset.tab;
      load();
    });
  });

  root.querySelector('#lb-sport').addEventListener('change', load);

  function medalIcon(rank) {
    if (rank === 1) return '<span class="text-xl">🥇</span>';
    if (rank === 2) return '<span class="text-xl">🥈</span>';
    if (rank === 3) return '<span class="text-xl">🥉</span>';
    return `<span class="w-7 h-7 rounded-full bg-slate-100 grid place-items-center text-xs font-bold text-slate-500">${rank}</span>`;
  }

  function levelColor(level) {
    const map = { Elite: 'text-amber-500', Advanced: 'text-purple-500', Intermediate: 'text-blue-500', Amateur: 'text-emerald-500', Rookie: 'text-slate-400' };
    return map[level] || 'text-slate-400';
  }

  async function load() {
    const board = root.querySelector('#lb-board');
    const meEl  = root.querySelector('#lb-me');
    if (!board) return;
    board.innerHTML = '<div class="skeleton h-16 rounded-2xl"></div><div class="skeleton h-16 rounded-2xl"></div><div class="skeleton h-16 rounded-2xl"></div>';
    if (meEl) meEl.classList.add('hidden');

    const sport = root.querySelector('#lb-sport').value;
    const endpoint = activeTab === 'friends'
      ? `/api/leaderboards/buddies${sport ? '?sport=' + sport : ''}`
      : `/api/leaderboards/global${sport ? '?sport=' + sport : ''}`;

    let data;
    try { data = await api.get(endpoint); }
    catch(e) {
      board.innerHTML = '<p class="text-sm text-slate-500 text-center py-4">Could not load leaderboard.</p>';
      return;
    }

    const items = data.leaderboard || [];
    if (!items.length) {
      board.innerHTML = activeTab === 'friends'
        ? '<div class="glass-card p-6 text-center"><i class="fa-solid fa-people-group text-3xl text-slate-300 mb-2"></i><p class="font-semibold text-slate-600">No friends on the board yet</p><p class="text-xs text-slate-400 mt-1">Add buddies to see them here</p><a href="#/buddies" class="btn-primary mt-3 inline-block text-sm">Find Buddies</a></div>'
        : '<p class="text-sm text-slate-500 text-center py-4">No entries yet — be the first!</p>';
      return;
    }

    // Find current user's position
    const myId = State.user?.id;
    const myEntry = items.find(x => x.user_id === myId);
    if (myEntry && meEl) {
      root.querySelector('#lb-me-text').textContent = `You are ranked #${myEntry.rank} with ${myEntry.score} pts`;
      meEl.classList.remove('hidden');
    }

    board.innerHTML = items.slice(0, 50).map(item => {
      const isMe = item.user_id === myId;
      const gender = item.gender || null;
      return `
        <div class="flex items-center gap-3 p-3 rounded-2xl ${isMe ? 'bg-orange-50 border-2 border-orange-200' : 'bg-white'} shadow-sm">
          ${medalIcon(item.rank)}
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-400 to-pink-500 grid place-items-center text-white text-sm flex-shrink-0">
            <i class="fa-solid ${genderIcon(gender)}"></i>
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-bold text-sm truncate">${escapeHtml(item.username || 'Athlete')}${isMe ? ' <span class="text-orange-500 text-xs">(you)</span>' : ''}</p>
            <p class="text-xs ${levelColor(item.level)}">${escapeHtml(item.level || 'Rookie')}</p>
          </div>
          <div class="text-right flex-shrink-0">
            <p class="font-extrabold text-sm text-slate-900">${item.score}</p>
            <p class="text-[10px] text-slate-400">pts</p>
          </div>
        </div>`;
    }).join('');
  }

  load();
}

// ===================== BUDDIES =====================
async function render_buddies(root) {
  if (!root) return;
  $('#header-title') && ($('#header-title').textContent = 'Buddies');

  root.innerHTML = `
    <div class="grid gap-4 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>

      <!-- Search -->
      <div class="glass-card p-4">
        <h3 class="font-bold mb-2 flex items-center gap-2"><i class="fa-solid fa-magnifying-glass text-orange-500"></i> Find athletes</h3>
        <div class="flex gap-2">
          <input id="buddy-search" class="input flex-1" placeholder="Search by username…" autocomplete="off">
          <button id="btn-search" class="btn-primary px-4"><i class="fa-solid fa-search"></i></button>
        </div>
        <div id="search-results" class="grid gap-2 mt-3"></div>
      </div>

      <!-- Pending requests -->
      <div class="glass-card p-4">
        <h3 class="font-bold mb-2 flex items-center gap-2">
          <i class="fa-solid fa-clock text-amber-500"></i> Pending requests
          <span id="req-count" class="hidden ml-auto text-xs bg-rose-500 text-white rounded-full px-2 py-0.5 font-bold"></span>
        </h3>
        <div id="buddy-reqs" class="grid gap-2"><p class="text-xs text-slate-400">Loading…</p></div>
      </div>

      <!-- My buddies -->
      <div class="glass-card p-4">
        <h3 class="font-bold mb-2 flex items-center gap-2"><i class="fa-solid fa-people-group text-blue-500"></i> My buddies</h3>
        <div id="buddy-list" class="grid gap-2"><p class="text-xs text-slate-400">Loading…</p></div>
      </div>
    </div>`;

  const q = sel => root.querySelector(sel);

  // Search
  async function doSearch() {
    const term = q('#buddy-search').value.trim();
    const res = q('#search-results');
    if (!res) return;
    if (term.length < 2) { res.innerHTML = '<p class="text-xs text-slate-400">Type at least 2 characters.</p>'; return; }
    res.innerHTML = '<p class="text-xs text-slate-400"><i class="fa-solid fa-spinner fa-spin"></i> Searching…</p>';
    try {
      const data = await api.get('/api/buddies/search?q=' + encodeURIComponent(term));
      const users = data.users || [];
      if (!users.length) { res.innerHTML = '<p class="text-xs text-slate-400">No users found.</p>'; return; }
      res.innerHTML = users.map(u => `
        <div class="flex items-center gap-3 bg-white rounded-xl p-3">
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-400 to-pink-500 grid place-items-center text-white flex-shrink-0">
            <i class="fa-solid fa-user"></i>
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-semibold text-sm truncate">${escapeHtml(u.display_name || u.username)}</p>
            <p class="text-xs text-slate-400">@${escapeHtml(u.username)}${u.sport ? ' · ' + prettySport(u.sport) : ''}</p>
          </div>
          <button class="btn-primary text-xs px-3 py-1.5 flex-shrink-0" data-uid="${u.id}" data-uname="${escapeHtml(u.username)}">
            <i class="fa-solid fa-user-plus"></i> Add
          </button>
        </div>`).join('');
      res.querySelectorAll('[data-uid]').forEach(btn => {
        btn.addEventListener('click', async () => {
          btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
          try {
            await api.post('/api/buddies/request', { target_user_id: btn.dataset.uid });
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Sent';
            btn.classList.replace('btn-primary', 'btn-secondary');
            toast('Buddy request sent to @' + btn.dataset.uname);
          } catch(e) {
            btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Add';
            toast(e.message || 'Could not send request', 'error');
          }
        });
      });
    } catch(e) { res.innerHTML = '<p class="text-xs text-rose-500">Search failed.</p>'; }
  }

  q('#btn-search').addEventListener('click', doSearch);
  q('#buddy-search').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

  // Load buddies list
  async function loadBuddies() {
    const listEl = q('#buddy-list');
    const reqsEl = q('#buddy-reqs');
    const reqCount = q('#req-count');
    if (!listEl || !reqsEl) return;

    try {
      const data = await api.get('/api/buddies/');
      const buddies = data.buddies || [];

      // Split into accepted, pending-incoming, pending-outgoing
      const accepted  = buddies.filter(b => b.status === 'accepted');
      const incoming  = buddies.filter(b => b.status === 'pending' && !b.is_sender);
      const outgoing  = buddies.filter(b => b.status === 'pending' && b.is_sender);

      // Pending requests (incoming)
      if (reqCount) {
        if (incoming.length > 0) { reqCount.textContent = incoming.length; reqCount.classList.remove('hidden'); }
        else reqCount.classList.add('hidden');
      }

      reqsEl.innerHTML = incoming.length ? incoming.map(b => `
        <div class="flex items-center gap-3 bg-white rounded-xl p-3">
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-400 to-indigo-500 grid place-items-center text-white flex-shrink-0">
            <i class="fa-solid fa-user"></i>
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-semibold text-sm">@${escapeHtml(b.username || 'Unknown')}</p>
            <p class="text-xs text-slate-400">${prettySport(b.sport) || 'Athlete'}</p>
          </div>
          <div class="flex gap-2 flex-shrink-0">
            <button class="btn-primary text-xs px-3 py-1.5" data-accept="${b.user_id}"><i class="fa-solid fa-check"></i></button>
            <button class="btn-secondary text-xs px-3 py-1.5" data-decline="${b.user_id}"><i class="fa-solid fa-xmark"></i></button>
          </div>
        </div>`).join('')
        : outgoing.length ? `<p class="text-xs text-slate-400">${outgoing.length} request${outgoing.length > 1 ? 's' : ''} sent, waiting for reply.</p>`
        : '<p class="text-xs text-slate-400">No pending requests.</p>';

      // Accept / decline handlers
      reqsEl.querySelectorAll('[data-accept]').forEach(btn => {
        btn.addEventListener('click', async () => {
          try { await api.post('/api/buddies/accept', { source_user_id: btn.dataset.accept }); toast('Buddy added!'); loadBuddies(); }
          catch(e) { toast(e.message || 'Error', 'error'); }
        });
      });
      reqsEl.querySelectorAll('[data-decline]').forEach(btn => {
        btn.addEventListener('click', async () => {
          // No decline endpoint — just reload (the request stays pending but user ignores it)
          toast('Request ignored');
          btn.closest('div.flex').remove();
        });
      });

      // Accepted buddies
      listEl.innerHTML = accepted.length ? accepted.map(b => `
        <div class="flex items-center gap-3 bg-white rounded-xl p-3">
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 grid place-items-center text-white flex-shrink-0">
            <i class="fa-solid fa-user"></i>
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-semibold text-sm">@${escapeHtml(b.username || 'Unknown')}</p>
            <p class="text-xs text-slate-400">${prettySport(b.sport) || 'Athlete'}</p>
          </div>
          <a href="/u/${escapeHtml(b.username || '')}" target="_blank" class="btn-secondary text-xs px-3 py-1.5 flex-shrink-0">
            <i class="fa-solid fa-up-right-from-square"></i>
          </a>
        </div>`).join('')
        : '<p class="text-xs text-slate-400">No buddies yet — search for athletes above.</p>';

    } catch(e) {
      if (listEl) listEl.innerHTML = '<p class="text-xs text-rose-500">Could not load buddies.</p>';
    }
  }

  loadBuddies();
}

// ===================== CHALLENGES =====================
async function render_challenges(root) {
  $('#header-title') && ($('#header-title').textContent = 'Challenges');
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>
      <div class="flex gap-2"><button id="new-ch" class="btn-primary text-sm"><i class="fa-solid fa-plus"></i> New challenge</button>
        <div class="ml-auto flex gap-1 text-xs"><button data-f="public" class="btn-primary">Public</button><button data-f="joined" class="btn-secondary">Joined</button><button data-f="mine" class="btn-secondary">Mine</button></div>
      </div>
      <div id="ch-list" class="grid gap-3"></div>
    </div>`;
  let filter = 'public';
  async function load() {
    const j = await api.get('/api/challenges/?filter=' + filter);
    $('#ch-list').innerHTML = (j.challenges || []).map(c => `
      <a href="#/challenge/${c.id}" class="glass-card p-4 hover:shadow-md transition block">
        <div class="flex items-center gap-2"><p class="font-bold">${escapeHtml(c.title)}</p>${c.joined ? '<span class="chip-green chip">Joined</span>' : ''}<span class="ml-auto chip">${escapeHtml(c.metric)} · ${c.target}</span></div>
        <p class="text-xs text-slate-500 mt-1">${dayjs(c.start_date).format('DD MMM')} → ${dayjs(c.end_date).format('DD MMM')} · ${c.member_count} member${c.member_count !== 1 ? 's' : ''}${c.sport ? ' · ' + prettySport(c.sport) : ''}</p>
        ${c.description ? `<p class="text-sm mt-1">${escapeHtml(c.description)}</p>` : ''}
      </a>`).join('') || '<p class="text-sm text-slate-500">No challenges in this view.</p>';
  }
  $$('#app-root [data-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; $$('#app-root [data-f]').forEach(x => x.classList.replace('btn-primary', 'btn-secondary')); b.classList.replace('btn-secondary', 'btn-primary'); load(); }));
  $('#new-ch').addEventListener('click', () => {
    const today = new Date().toISOString().slice(0, 10);
    const plus7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    modal(`<h3 class="font-bold">New challenge</h3>
      <form id="frm" class="grid gap-2 mt-3">
        <label class="text-xs font-semibold">Title<input class="input mt-1" name="title" required></label>
        <label class="text-xs font-semibold">Description<input class="input mt-1" name="description"></label>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-xs font-semibold">Sport
            <select name="sport" class="input mt-1"><option value="">Any</option><option value="athletics">Athletics</option><option value="badminton">Badminton</option><option value="table_tennis">Table Tennis</option></select>
          </label>
          <label class="text-xs font-semibold">Metric
            <select name="metric" class="input mt-1" required><option value="distance_km">Distance (km)</option><option value="sessions">Sessions</option><option value="streak_days">Streak (days)</option><option value="minutes">Minutes</option></select>
          </label>
        </div>
        <label class="text-xs font-semibold">Target<input type="number" step="0.1" class="input mt-1" name="target" required></label>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-xs font-semibold">Start<input type="date" class="input mt-1" name="start_date" value="${today}" required></label>
          <label class="text-xs font-semibold">End<input type="date" class="input mt-1" name="end_date" value="${plus7}" required></label>
        </div>
        <label class="flex items-center gap-2"><input type="checkbox" name="is_public" checked> Public</label>
        <div class="flex gap-2 mt-2"><button type="button" class="btn-ghost ml-auto" id="cancel">Cancel</button><button class="btn-primary">Create</button></div>
      </form>`, (card) => {
      card.querySelector('#cancel').addEventListener('click', closeModal);
      card.querySelector('#frm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        try {
          await api.post('/api/challenges/', { title: f.title.value, description: f.description.value, sport: f.sport.value || null, metric: f.metric.value, target: Number(f.target.value), start_date: f.start_date.value, end_date: f.end_date.value, is_public: f.is_public.checked });
          closeModal(); toast('Challenge created'); load();
        } catch (er) { toast(er.message, 'error'); }
      });
    });
  });
  load();
}

async function render_challenge_detail(root, params) {
  const id = params[0];
  $('#header-title') && ($('#header-title').textContent = 'Challenge');
  root.innerHTML = `<div class="skeleton h-32 mt-3"></div>`;
  try {
    const j = await api.get('/api/challenges/' + id);
    const c = j.challenge;
    const myEntry = (j.leaderboard || []).find(m => m.id === State.user.id);
    const joined = !!myEntry;
    root.innerHTML = `
      <div class="grid gap-3 mt-2">
        <a href="#/challenges" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>
        <div class="glass-card p-5">
          <p class="font-extrabold text-xl">${escapeHtml(c.title)}</p>
          <p class="text-sm text-slate-600 mt-1">${dayjs(c.start_date).format('DD MMM')} → ${dayjs(c.end_date).format('DD MMM')} · ${escapeHtml(c.metric)} · target ${c.target}</p>
          ${c.description ? `<p class="text-sm mt-2">${escapeHtml(c.description)}</p>` : ''}
          <div class="mt-3 flex gap-2"><button id="join" class="${joined ? 'btn-secondary' : 'btn-primary'}">${joined ? 'Leave' : 'Join'}</button>${joined ? `<span class="chip-green chip ml-auto">Your progress: ${(j.my_progress || 0).toFixed(1)}</span>` : ''}</div>
        </div>
        <div class="glass-card p-4">
          <h3 class="font-bold">Leaderboard</h3>
          <div class="grid gap-2 mt-2">
            ${(j.leaderboard || []).map((m, i) => `<div class="flex items-center gap-2 p-2 bg-white rounded-xl"><span class="w-6 text-center font-bold">${i + 1}</span><span class="font-semibold">${escapeHtml(m.display_name || m.username)}</span><span class="ml-auto chip">${(m.progress || 0).toFixed(1)} / ${c.target}</span></div>`).join('') || '<p class="text-xs text-slate-500">No members yet.</p>'}
          </div>
        </div>
      </div>`;
    $('#join').addEventListener('click', async () => {
      try { await api.post(`/api/challenges/${id}/${joined ? 'leave' : 'join'}`, {}); toast(joined ? 'Left' : 'Joined'); render_challenge_detail(root, params); }
      catch (er) { toast(er.message, 'error'); }
    });
  } catch (er) { root.innerHTML = `<p class="text-rose-700 mt-4">${escapeHtml(er.message)}</p>`; }
}

// ===================== COACHES =====================
async function render_coaches(root) {
  $('#header-title') && ($('#header-title').textContent = 'Coaches');
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>
      <div class="glass-card p-3 flex gap-2 flex-wrap items-center">
        <select id="c-sport" class="input max-w-[150px]"><option value="">All sports</option><option value="athletics">Athletics</option><option value="badminton">Badminton</option><option value="table_tennis">Table Tennis</option></select>
        <input id="c-city" class="input max-w-[150px]" placeholder="City">
        <label class="flex items-center gap-1 text-xs"><input type="checkbox" id="c-ver"> Verified only</label>
        <button id="register" class="btn-secondary ml-auto text-sm"><i class="fa-solid fa-plus"></i> I'm a coach</button>
      </div>
      <div id="c-list" class="grid gap-3"></div>
      <div class="glass-card p-4">
        <h3 class="font-bold">My session requests</h3>
        <div id="c-mine" class="grid gap-2 mt-2"></div>
      </div>
    </div>`;
  async function load() {
    const sport = $('#c-sport').value, city = $('#c-city').value, ver = $('#c-ver').checked;
    const j = await api.get(`/api/coaches/?${sport ? 'sport=' + sport + '&' : ''}${city ? 'city=' + encodeURIComponent(city) + '&' : ''}${ver ? 'verified=true' : ''}`);
    $('#c-list').innerHTML = (j.coaches || []).map(c => `
      <div class="glass-card p-4">
        <div class="flex items-center gap-2"><p class="font-bold">${escapeHtml(c.display_name)}</p>${c.verified ? '<span class="chip-green chip">Verified</span>' : '<span class="chip-violet chip">Unverified</span>'}<span class="ml-auto text-sm font-semibold">★ ${c.rating || '4.5'}</span></div>
        <p class="text-xs text-slate-500 mt-1">${(c.sports || []).map(prettySport).join(', ')}${c.city ? ' · ' + escapeHtml(c.city) : ''}${c.hourly_fee_inr ? ` · ₹${c.hourly_fee_inr}/hr` : ''}</p>
        ${c.bio ? `<p class="text-sm mt-1">${escapeHtml(c.bio)}</p>` : ''}
        <div class="mt-2 flex gap-2"><button data-c="${c.id}" class="btn-primary text-sm">Request session</button></div>
      </div>`).join('') || '<p class="text-sm text-slate-500">No coaches match.</p>';
    $$('#c-list [data-c]').forEach(b => b.addEventListener('click', () => coachRequest(b.dataset.c, load)));
    const mine = await api.get('/api/coaches/me/requests');
    $('#c-mine').innerHTML = (mine.requests || []).map(r => `<div class="flex items-center gap-2 p-2 bg-white rounded-xl"><div><p class="font-semibold">${escapeHtml(r.display_name)}</p><p class="text-xs text-slate-500">${r.preferred_date || 'flexible'} · ${escapeHtml(r.message || '')}</p></div><span class="ml-auto chip">${escapeHtml(r.status)}</span></div>`).join('') || '<p class="text-xs text-slate-500">None.</p>';
  }
  $('#c-sport').addEventListener('change', load);
  $('#c-city').addEventListener('input', () => { clearTimeout(window._cT); window._cT = setTimeout(load, 250); });
  $('#c-ver').addEventListener('change', load);
  $('#register').addEventListener('click', () => {
    modal(`<h3 class="font-bold">Register as a coach</h3>
      <form id="frm" class="grid gap-2 mt-3">
        <label class="text-xs font-semibold">Display name<input class="input mt-1" name="display_name" required></label>
        <label class="text-xs font-semibold">Sports (comma)<input class="input mt-1" name="sports" placeholder="athletics, badminton" required></label>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-xs font-semibold">City<input class="input mt-1" name="city"></label>
          <label class="text-xs font-semibold">State<input class="input mt-1" name="state"></label>
        </div>
        <label class="text-xs font-semibold">Hourly fee ₹<input type="number" class="input mt-1" name="hourly_fee_inr"></label>
        <label class="text-xs font-semibold">Contact email<input type="email" class="input mt-1" name="contact_email"></label>
        <label class="text-xs font-semibold">Bio<input class="input mt-1" name="bio"></label>
        <div class="flex gap-2 mt-2"><button type="button" class="btn-ghost ml-auto" id="cancel">Cancel</button><button class="btn-primary">Submit</button></div>
      </form>`, (card) => {
      card.querySelector('#cancel').addEventListener('click', closeModal);
      card.querySelector('#frm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const sports = f.sports.value.split(',').map(s => s.trim()).filter(Boolean);
        try {
          await api.post('/api/coaches/register', { display_name: f.display_name.value, sports, city: f.city.value, state: f.state.value, hourly_fee_inr: Number(f.hourly_fee_inr.value) || null, contact_email: f.contact_email.value, bio: f.bio.value });
          closeModal(); toast('Submitted — pending verification'); load();
        } catch (er) { toast(er.message, 'error'); }
      });
    });
  });
  load();
}

// ===================== ADMIN =====================
async function render_admin(root) {
  $('#header-title') && ($('#header-title').textContent = 'Admin');
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <div class="glass-card p-4">
        <h3 class="font-bold">Coach Verification</h3>
        <p class="text-xs text-slate-500 mt-1">Only admins can view this page. Verify new coach registrations.</p>
      </div>
      <div id="admin-coach-list" class="grid gap-3"></div>
    </div>`;

  async function load() {
    try {
      const j = await api.get('/api/admin/coaches/pending');
      const list = j.coaches || [];
      $('#admin-coach-list').innerHTML = list.map(c => `
        <div class="glass-card p-4">
          <div class="flex items-center gap-2">
            <p class="font-bold">${escapeHtml(c.display_name || 'Coach')}</p>
            <span class="ml-auto chip-violet chip">Pending</span>
          </div>
          <p class="text-xs text-slate-500 mt-1">${(c.sports || []).map(prettySport).join(', ')}${c.city ? ' · ' + escapeHtml(c.city) : ''}${c.state ? ', ' + escapeHtml(c.state) : ''}</p>
          ${c.bio ? `<p class="text-sm mt-2">${escapeHtml(c.bio)}</p>` : ''}
          <div class="mt-3 flex gap-2">
            <button class="btn-primary text-sm" data-verify="${c.id}">Verify</button>
            <button class="btn-secondary text-sm" data-reject="${c.id}">Reject</button>
          </div>
        </div>`).join('') || '<p class="text-sm text-slate-500">No pending coaches.</p>';

      $$('#admin-coach-list [data-verify]').forEach(b => b.addEventListener('click', async () => {
        const btn = b;
        btn.disabled = true;
        btn.textContent = 'Verifying...';
        try {
          await api.post(`/api/admin/coaches/${btn.dataset.verify}/verify`, {});
          toast('Coach verified');
          load();
        } catch (e) {
          toast(e.message || 'Failed to verify', 'error');
          btn.disabled = false;
          btn.textContent = 'Verify';
        }
      }));

      $$('#admin-coach-list [data-reject]').forEach(b => b.addEventListener('click', async () => {
        const btn = b;
        btn.disabled = true;
        btn.textContent = 'Rejecting...';
        try {
          await api.post(`/api/admin/coaches/${btn.dataset.reject}/reject`, {});
          toast('Coach rejected');
          load();
        } catch (e) {
          toast(e.message || 'Failed to reject', 'error');
          btn.disabled = false;
          btn.textContent = 'Reject';
        }
      }));
    } catch (e) {
      if (e.status === 401) {
        root.innerHTML = `<div class="glass-card p-5 text-slate-700">Please log in to access admin. <a class="text-orange-600 font-semibold" href="#/login">Go to login</a></div>`;
        return;
      }
      root.innerHTML = `<div class="glass-card p-5 text-rose-700">${escapeHtml(e.message || 'Forbidden')}</div>`;
    }
  }

  load();
}

function coachRequest(id, after) {
  modal(`<h3 class="font-bold">Request a session</h3>
    <form id="frm" class="grid gap-2 mt-3">
      <label class="text-xs font-semibold">Preferred date<input type="date" class="input mt-1" name="preferred_date"></label>
      <label class="text-xs font-semibold">Message<textarea class="input mt-1 min-h-[80px]" name="message" placeholder="Goal, level, schedule…"></textarea></label>
      <div class="flex gap-2 mt-2"><button type="button" class="btn-ghost ml-auto" id="cancel">Cancel</button><button class="btn-primary">Send</button></div>
    </form>`, (card) => {
    card.querySelector('#cancel').addEventListener('click', closeModal);
    card.querySelector('#frm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      try { await api.post(`/api/coaches/${id}/request`, { preferred_date: f.preferred_date.value, message: f.message.value }); closeModal(); toast('Request sent'); after && after(); }
      catch (er) { toast(er.message, 'error'); }
    });
  });
}

// ===================== NOTIFICATIONS =====================
async function render_notifications(root) {
  $('#header-title') && ($('#header-title').textContent = 'Notifications');
  let j = null;
  root.innerHTML = `
    <div class="grid gap-3 mt-2">
      <a href="#/profile" class="text-sm text-orange-600 font-semibold"><i class="fa-solid fa-arrow-left"></i> Back</a>
      <div class="flex"><h2 class="text-lg font-bold">Activity Center</h2></div>
      <div id="nl" class="grid gap-2"></div>
      <button id="feed-more" class="btn-secondary mx-auto mt-2">Load more</button>
    </div>`;
  let offset = 0;
  async function loadFeed() {
    const r = await api.get(`/api/feed/?offset=${offset}&limit=8`);
    const host = $('#nl');
    if (offset === 0) host.innerHTML = '';
    if (!r.items.length && offset === 0) host.innerHTML = `<div class="glass-card p-8 text-center"><div class="w-12 h-12 bg-slate-100 rounded-full grid place-items-center mx-auto mb-3"><i class="fa-solid fa-sparkles text-slate-300"></i></div><p class="text-sm text-slate-500 font-medium">No activity yet.</p></div>`;
    for (const it of r.items) host.appendChild(renderFeedItem(it));
    offset += r.items.length;
    if (r.items.length < 8) $('#feed-more').classList.add('hidden');
  }
  $('#feed-more').addEventListener('click', loadFeed);
  await loadFeed();
}

// ===================== PUBLIC PROFILE =====================
async function render_public_profile(root, params) {
  const username = params[0];
  $('#header-title') && ($('#header-title').textContent = '@' + username);
  root.innerHTML = `<div class="skeleton h-40 mt-3 rounded-2xl"></div>`;
  try {
    // Backend returns flat: { username, display_name, sport, secondary_sport, bio, score, level, recent_badges, recent_activities }
    const j = await api.get('/api/u/' + encodeURIComponent(username));

    const badges   = j.recent_badges   || [];
    const recent   = j.recent_activities || [];
    const score    = j.score  || 0;
    const level    = j.level  || 'Rookie';

    function levelColor(l) {
      return { Elite: 'text-amber-500', Advanced: 'text-purple-500', Intermediate: 'text-blue-500', Amateur: 'text-emerald-500', Rookie: 'text-slate-400' }[l] || 'text-slate-400';
    }

    root.innerHTML = `
      <div class="grid gap-4 mt-2">
        <!-- Hero card -->
        <div class="glass-card p-5 text-center">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-orange-500 to-pink-500 grid place-items-center text-white shadow-md">
            <i class="fa-solid fa-user text-3xl"></i>
          </div>
          <p class="font-extrabold text-xl mt-3">${escapeHtml(j.display_name || j.username || 'Athlete')}</p>
          <p class="text-sm text-slate-500">@${escapeHtml(j.username || username)}</p>
          ${j.bio ? `<p class="text-sm mt-3 text-slate-600 leading-relaxed">${escapeHtml(j.bio)}</p>` : ''}
          <div class="flex items-center justify-center gap-3 mt-4">
            <div class="bg-orange-50 rounded-xl px-4 py-2 text-center">
              <p class="text-xl font-extrabold text-orange-500">${score}</p>
              <p class="text-[10px] text-slate-400">Journey Score</p>
            </div>
            <div class="bg-purple-50 rounded-xl px-4 py-2 text-center">
              <p class="text-sm font-bold ${levelColor(level)}">${escapeHtml(level)}</p>
              <p class="text-[10px] text-slate-400">Level</p>
            </div>
            <div class="bg-emerald-50 rounded-xl px-4 py-2 text-center">
              <p class="text-sm font-bold text-emerald-600">${badges.length}</p>
              <p class="text-[10px] text-slate-400">Badges</p>
            </div>
          </div>
        </div>

        <!-- Sports -->
        <div class="glass-card p-4">
          <h3 class="font-bold mb-2 flex items-center gap-2"><i class="fa-solid fa-person-running text-orange-500"></i> Sports</h3>
          <div class="flex flex-wrap gap-2">
            ${j.sport ? `<span class="chip bg-orange-100 text-orange-700">${prettySport(j.sport)}</span>` : ''}
            ${j.secondary_sport ? `<span class="chip bg-blue-100 text-blue-700">${prettySport(j.secondary_sport)} <span class="text-[10px]">(secondary)</span></span>` : ''}
            ${!j.sport && !j.secondary_sport ? '<p class="text-xs text-slate-400">No sports listed.</p>' : ''}
          </div>
        </div>

        <!-- Badges -->
        ${badges.length ? `
        <div class="glass-card p-4">
          <h3 class="font-bold mb-3 flex items-center gap-2"><i class="fa-solid fa-medal text-amber-500"></i> Badges</h3>
          <div class="grid grid-cols-3 gap-2">
            ${badges.map(b => `
              <div class="flex flex-col items-center gap-1 p-2 bg-white rounded-xl text-center">
                <i class="fa-solid fa-medal text-amber-500 text-lg"></i>
                <p class="text-[11px] font-semibold text-slate-700 leading-tight">${escapeHtml(b.title || b.code || '')}</p>
              </div>`).join('')}
          </div>
        </div>` : ''}

        <!-- Recent activities -->
        ${recent.length ? `
        <div class="glass-card p-4">
          <h3 class="font-bold mb-3 flex items-center gap-2"><i class="fa-solid fa-route text-blue-500"></i> Recent activities</h3>
          <div class="grid gap-2">
            ${recent.map(a => `
              <div class="flex items-center gap-3 bg-white rounded-xl p-3">
                <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-400 to-cyan-500 grid place-items-center text-white flex-shrink-0">
                  <i class="fa-solid fa-person-running text-sm"></i>
                </div>
                <div>
                  <p class="font-semibold text-sm">${prettySport(a.sport) || 'Activity'} · ${a.distance_m ? (a.distance_m / 1000).toFixed(2) + ' km' : ''} ${a.duration_sec ? '· ' + fmtDur(a.duration_sec) : ''}</p>
                  <p class="text-xs text-slate-400">${a.started_at ? dayjs(a.started_at).format('DD MMM YYYY') : ''}</p>
                </div>
              </div>`).join('')}
          </div>
        </div>` : ''}

        <a href="/" class="text-center text-xs text-slate-400 pb-4 block">Powered by Kreeda</a>
      </div>`;
  } catch(e) {
    const msg = e.status === 403 ? 'This athlete has set their profile to private.' : (e.message || 'Profile not found.');
    root.innerHTML = `
      <div class="glass-card p-6 mt-3 text-center">
        <i class="fa-solid fa-lock text-3xl text-slate-300 mb-3"></i>
        <p class="font-bold text-slate-700">Profile unavailable</p>
        <p class="text-sm text-slate-400 mt-1">${escapeHtml(msg)}</p>
        <a href="/" class="btn-primary mt-4 inline-block">Go to Kreeda</a>
      </div>`;
  }
}

// ===================== Start =====================
boot();
