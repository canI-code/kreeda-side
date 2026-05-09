# Kreeda — AI sports coach for India

## Project Overview
- **Name**: Kreeda
- **Goal**: Mobile-first sports training companion for Indian users ≤30. AI-driven onboarding, day-by-day plans, GPS tracking, pose analysis, badges, events, buddies, challenges, coaches.
- **Phases live**: 1 (Athletics) · 2 (Badminton, Table Tennis) · 3 (Buddies, Challenges, Coaches, Mini-event submissions, Public profiles, Notifications)

## URLs
- **Local dev**: http://localhost:3000
- **Sandbox (current)**: https://3000-imcqxarxg5982pm3ss0c7-b237eb32.sandbox.novita.ai
- **Health**: `/api/health` · **Status**: `/api/status`

## Tech Stack
- Hono on Cloudflare Pages/Workers · TypeScript · Vite
- Cloudflare D1 (SQLite) for all general data — 26 tables across 2 migrations
- AI multi-agent fallback chain: Gemini → Groq → NVIDIA NIM → OpenRouter → deterministic mock (works without keys)
- Browser Geolocation + Leaflet (CDN) for live GPS map
- MediaPipe-style pose overlay rendered client-side; only metadata persisted
- TailwindCSS + FontAwesome (CDN), glassmorphism cream UI
- Web Crypto for SHA-256 PII hashing + PBKDF2 password hashing (no Node crypto)

## Currently Completed Features

### Phase 1 — Athletics core
- Email + password signup, mock Google OAuth handoff, session cookies
- 5-step onboarding: personal stats (auto-BMI), 7-question body-type quiz (Ectomorph/Mesomorph/Endomorph), sport+sub-sport, free-text experience extractor, AI profile summary
- First-time interactive tutorial overlay (5 spotlight stops)
- Personalized feed: 80% sport-specific, 10% complementary sport, 10% general Indian sports news, plus AI tips & coach nudges
- GPS activity tracker (run/cycle/walk) with live map, distance, pace, speed, splits, calories, route replay
- Badges: streak (3, 7, 14, 30, 60, 100 days), milestones (first run, 5K, 10K, half-marathon, marathon), pace +10% improvement; Sports Journey Score 0–1000; Rookie → Amateur → Intermediate → Advanced → Elite
- Indian events calendar with goal-setting (rebuilds plan on goal change), sponsor & mini-event flags
- AI Coach chat with full user context, refuses unsafe asks (deterministic safety guard before LLM)
- News feed via on-demand RSS pull (ESPN India, The Hindu Sports, Olympics.com) plus on-demand AI summaries marked "AI"
- Pose analysis: live indoor mode with skeleton overlay + voice feedback, record-and-analyze 10s mode (only metadata stored)
- Behavior tracking on adherence updates and missed sessions
- Diet plan generation, daily diet log, water intake tracking
- Reports (weekly, monthly, yearly) with adherence %, by-sport breakdown, AI suggestion
- Opt-in leaderboards segmented by age group (u18, 18-22, 23-26, 27-30) and sport, with anonymous mode

### Phase 2 — Multi-sport
- Badminton (Singles, Doubles, Mixed Doubles) and Table Tennis (Singles, Doubles)
- Sport-specific drills, plan templates and AI sport-guidance prompt injection
- Primary sport switcher + secondary sport (cross-training) on profile
- Per-sport Journey Scores in `sport_scores` table; recomputed automatically on activity log
- Sport-aware feed, events, leaderboards, and challenges

### Phase 3 — Community & real-world connect
- **Buddies**: opt-in finder by sport/region/level, request → accept/decline, in-app notifications on both sides, mutual buddy list
- **Challenges**: create group challenges (distance_km / sessions / streak_days / minutes), join/leave, live progress recomputed from activities, shared leaderboard, public/private toggle, filters (public / joined / mine)
- **Coaches**: directory filterable by sport + city + verified-only, self-registration flow (pending verification), session-request workflow, "my requests" view
- **Mini-event submissions**: platform-organized virtual events with metric (seconds/meters/count), one submission per user per event, leaderboard with correct sort direction (lower-is-better aware)
- **Public athlete profile**: opt-in `/u/<username>` page exposing display name, sports, AI summary, score, level, badges, recent activities, totals
- **Notifications**: in-app center with badge dot, kinds (badge/nudge/buddy/challenge/coach/event), mark-one or mark-all read

## Functional Entry URIs

### Pages
- `GET /` — Landing
- `GET /app`, `GET /app/*` — SPA shell (hash-routed)
- `GET /u/:username` — Public athlete profile (SPA shell)
- `GET /favicon.svg`, `/favicon.ico`

### Auth
- `POST /api/auth/signup` — `{email, password, username, display_name}`
- `POST /api/auth/login` — `{email, password}`
- `POST /api/auth/oauth/google/mock` — `{email, name}`
- `POST /api/auth/logout`
- `GET  /api/auth/me`

### Profile / Onboarding
- `POST /api/profile/personal` — `{dob, gender, height_cm, weight_kg, health_issues?, body_deformations?}` → returns BMI + age, blocks if age > 30
- `POST /api/profile/body-type` — `{answers}` → AI-classified body type
- `POST /api/profile/sport` — `{sport, sub_sport}`
- `POST /api/profile/experience` — `{text}` → AI-extracted record
- `POST /api/profile/finalize` — generates AI profile summary, marks onboarding complete
- `POST /api/profile/tutorial-done`
- `POST /api/profile/secondary-sport` — `{sport, sub_sport}`
- `POST /api/profile/switch-sport` — `{sport, sub_sport}`
- `POST /api/profile/public-toggle` — `{enabled}`
- `GET  /api/profile/me`

### Plan / Diet
- `POST /api/plan/generate` — `{goal_id?, weeks?}`
- `GET  /api/plan/active`
- `POST /api/plan/adherence/:id` — `{status, activity_id?}`
- `GET/POST /api/plan/goals`
- `POST /api/plan/diet/generate`
- `GET  /api/plan/diet/active`
- `POST /api/plan/diet/log` — `{water_ml, meals?, adherence_pct, notes?}`
- `GET  /api/plan/diet/today`

### Activities / Badges
- `POST /api/activities` — `{type, sport, distance_m, duration_sec, route?, splits?, ...}`
- `GET  /api/activities?limit=&offset=`
- `GET  /api/activities/:id`
- `GET  /api/badges`
- `GET  /api/badges/score`
- `POST /api/badges/recompute`

### Feed / News / Events
- `GET  /api/feed?limit=&offset=`
- `POST /api/feed/interaction` — `{kind, ref, action}`
- `GET  /api/news?sport=&limit=&offset=`
- `POST /api/news/refresh` — pulls RSS into D1
- `POST /api/news/:id/summarize`, `POST /api/news/:id/bookmark`, `DELETE /api/news/:id/bookmark`
- `GET  /api/news/me/bookmarks`
- `GET  /api/events?sport=&upcoming=`
- `GET  /api/events/:id`
- `POST /api/events/:id/set-goal`
- `POST /api/events/:id/submit` (mini-events) — `{metric_value, metric_unit?, activity_id?, notes?}`
- `GET  /api/events/:id/leaderboard`

### Coach / Pose
- `GET  /api/coach/history`
- `POST /api/coach/ask` — `{question}` (refuses unsafe asks)
- `POST /api/pose/session` — `{mode, sport, duration_sec, errors, overall_score, peaks?}`
- `GET  /api/pose/history`

### Reports / Leaderboards
- `GET  /api/reports/weekly|monthly|yearly`
- `GET  /api/leaderboards/optin`, `POST /api/leaderboards/optin`
- `GET  /api/leaderboards?sport=&age_group=&limit=`

### Phase 3
- `GET/POST /api/buddies/optin`, `GET /api/buddies/suggest`, `GET /api/buddies/list`, `GET /api/buddies/requests`
- `POST /api/buddies/request` `{to_user}`, `POST /api/buddies/respond` `{from_user, accept}`
- `GET/POST /api/challenges?filter=public|joined|mine`
- `GET /api/challenges/:id`, `POST /api/challenges/:id/join`, `POST /api/challenges/:id/leave`
- `GET /api/coaches?sport=&city=&verified=`, `GET /api/coaches/:id`
- `POST /api/coaches/register`, `POST /api/coaches/:id/request`, `GET /api/coaches/me/requests`
- `GET /api/notifications`, `POST /api/notifications/read-all`, `POST /api/notifications/:id/read`
- `GET /api/u/:username` (public profile JSON; 403 if not opted-in)

### Catalog / Health
- `GET /api/catalog/sports`
- `GET /api/health`, `GET /api/status`

Trailing slashes on `/api/*` are redirected (308) to the canonical path, so both `/api/events` and `/api/events/` work from the SPA.

## Data Architecture
- **D1 tables (26)**: `users`, `sessions`, `profiles` (+ `secondary_sport`, `secondary_sub_sport`, `public_profile`), `goals`, `training_plans`, `plan_adherence`, `activities`, `diet_plans`, `diet_logs`, `badges`, `journey_score`, `sport_scores`, `events`, `news_items`, `bookmarks`, `coach_chat`, `pose_sessions`, `leaderboard_optin`, `feed_interactions`, `behavior_log`, `buddy_optin`, `buddy_requests`, `challenges`, `challenge_members`, `coaches`, `coach_requests`, `event_submissions`, `notifications`
- **PII handling**: email and DOB stored as SHA-256 hashes only; passwords use PBKDF2-SHA256 (100k iterations) with random per-user salt; the `MONGO_*` env vars are wired in `Bindings` for an Atlas Data API swap when available
- **AI provider order** is configurable via `AI_PROVIDER_ORDER` env (default `gemini,groq,nvidia,openrouter`); falls back to deterministic mock when no keys are set, so the app is fully demonstrable offline

## User Guide
1. Visit the landing page → click **Start free** (or **Continue with Google** for the mock OAuth flow).
2. Complete the 5-step onboarding (DOB/gender/height/weight → body-type quiz → sport → experience → finalize). The AI generates a 14-day plan and an Indian-friendly diet plan.
3. Walk through the tutorial overlay (skip anytime).
4. **Feed** — see today's AI tip, upcoming events, sport news, missed-session nudges, and notifications.
5. **Tracker** — pick run/cycle/walk, allow location, hit Start. Live map + splits update in real time. Stop saves the activity, awards badges, recomputes Journey Score.
6. **Coach** — ask training/diet questions; the coach refuses unsafe asks (e.g., "10K in 3 days from zero").
7. **Events** — filter by sport; tap **Set as goal** to rebuild the plan around a race; submit results to mini-events for the platform leaderboard.
8. **Profile** — switch primary sport, add a secondary sport, toggle public profile (`/u/<username>`), open Badges, Reports, Pose, Diet, News, Leaderboards, Buddies, Challenges, Coaches, Notifications.
9. **Buddies** — opt-in with city + level → see suggestions → send/accept requests.
10. **Challenges** — create or join group challenges (km/sessions/streak-days/minutes) and watch the live shared leaderboard.
11. **Coaches** — filter the directory, request a session, or self-register as a coach.
12. **Pose analysis** — Live mode renders a skeleton overlay with voice feedback for treadmill use; Record-and-analyze runs a 10-second async pass. Only metadata is ever persisted.

## Sports Supported
- **Phase 1 — Athletics**: Marathon · Half Marathon · Sprints (100/200/400 m) · Mid-distance (800/1500/3000/5000/10000 m) · Throws (Shot Put, Javelin, Discus) · Jumps (Long, High)
- **Phase 2 — Badminton**: Singles · Doubles · Mixed Doubles
- **Phase 2 — Table Tennis**: Singles · Doubles

## Features Not Yet Implemented
- Real Supabase Auth callback (env hooks ready: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- MongoDB Atlas Data API for hashed PII (env hooks ready: `MONGO_DATA_API_URL`, `MONGO_DATA_API_KEY`, `MONGO_DB`)
- Real `@mediapipe/pose` (currently a deterministic skeleton overlay; the route + DB schema accept full landmark traces)
- Cron-trigger for periodic RSS refresh (currently on-demand via `POST /api/news/refresh`)
- Phase 4 sports: cricket, kabaddi, swimming
- PWA manifest + offline shell + installable icon set
- i18n: Hindi, Tamil, Bengali, Telugu

## Recommended Next Steps
1. Wire real Supabase Auth + Google OAuth callback (`SUPABASE_URL` + `SUPABASE_ANON_KEY` as Cloudflare secrets); migrate `users.email_hash` → Supabase user IDs.
2. Swap `users.password_hash` and `profiles.dob_hash` storage to MongoDB Atlas via Data API; keep D1 for non-PII.
3. Replace the mock pose overlay with `@mediapipe/pose` (CDN script, runs in Worker via `dynamic-import` from a CDN); persist same metadata shape.
4. Add a Cloudflare Cron Trigger calling `/api/news/refresh` every 30 min.
5. Provision real LLM keys as secrets (`GEMINI_API_KEY` / `GROQ_API_KEY` / `NVIDIA_API_KEY` / `OPENROUTER_API_KEY`); the multi-agent chain takes over automatically.
6. Implement coach verification admin UI + Stripe/Razorpay session payment.
7. Phase 4 sports & full PWA (manifest + service worker for offline plan view).

## Deployment
- **Platform**: Cloudflare Pages (Workers runtime). Project name (default): `webapp`.
- **Status**: Active in sandbox; production deploy pending Cloudflare API key setup.
- **Build**: `npm run build` → `dist/_worker.js` (~127 kB)
- **Local run**: `pm2 start ecosystem.config.cjs` (port 3000)
- **DB**: `npx wrangler d1 migrations apply webapp-production --local && npx wrangler d1 execute webapp-production --local --file=./seed.sql`
- **Last Updated**: 2026-05-06
#   k r e e d a - s i d e  
 