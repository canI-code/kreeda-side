# Athleti-Q — Project Vision

I want to build a fully working **web app** called **Kreeda**.

It is for people in India, age 30 and below, who have an interest in sports or want to learn a sport. The goal is to encourage Indian youth to pursue sports by removing the burden of finding a coach, proper guidance, diet planning, and structured training — all powered by AI, for free.

---

## Platform Type

- **Web app** (not a native mobile app).
- Mobile-first responsive design — most users will be on phones.
- Clean, smooth, energetic UI. No heavy dark themes. Balanced use of color — light backgrounds with vibrant accents.

---

## Tech Decisions

- **Auth:** Supabase Auth (Google OAuth + email/password with strong password enforcement).
- **Database:** Supabase Postgres for general data. MongoDB for PII — all PII is hashed before storage.
- **AI:** Multi-agent approach using free API tiers — Gemini, Groq, NVIDIA NIM, and OpenRouter. Each agent handles a specific domain (coach chat, feed curation, diet, news summarization). If one fails, the system falls back to the next.
- **Tracking:** GPS-based activity tracking (like Strava / Nike Run Club) using the browser's Geolocation API.
- **Pose Analysis:** MediaPipe running client-side in the browser. Video is never uploaded or stored in any database.

---

## Features

### 1. Onboarding & Profiling
When a new user visits, they see a landing page with a "Get Started" button. They sign up via Google or email/password. Then the system collects:
- Name, username, date of birth, gender
- Height, weight → system auto-calculates BMI
- Health issues, body deformations (optional)
- Body type (Ectomorph / Mesomorph / Endomorph). If the user doesn't know, the system asks 5-7 simple questions and determines it using AI.
- Sport selection → sub-sport selection
- AI conversation: the user describes their past experience in plain English. AI asks follow-up questions based on their profile (age, body type, sport) and extracts past records, training history, injury history, and current fitness level.
- Goal setting: user picks a target event/distance and timeframe.

After onboarding, AI generates an initial profile summary and a day-by-day training plan.

### 2. Interactive Tutorial (First-time only)
The app is feature-heavy and can be confusing for new users. When a user first enters the dashboard, a step-by-step tutorial overlay highlights each section (Feed, Tracker, Coach, Events, Profile). The user clicks "Next" to proceed. It can be replayed from Settings.

### 3. Personalized Feed
- 80% content matches the user's selected sport and sub-sport.
- 10% AI-suggested complementary sports — AI identifies natural aptitudes based on body type, performance data, and progress rate, and gently suggests trying complementary sports as cross-training (not as replacements).
- 10% general Indian sports news and trending content.
- The better the system knows a user (more activity data, more interactions), the stronger and more relevant the feed becomes.
- Feed items include: news articles, AI-generated summaries, training tips, event reminders, diet suggestions, achievement alerts, and coach nudges.

### 4. GPS Activity Tracking
- Running and cycling tracking, similar to Strava / Nike Run Club.
- Live map view showing the route in real-time.
- Metrics: distance, pace, time, speed, calories.
- Activity history with splits, pace charts, and route replay.
- This data also helps the AI understand the user's fitness level and progress.

### 5. Badges & Achievements
- Streak badges (3, 7, 14, 30, 60, 100 days).
- Milestone badges (first run, first 5K, 10K, half marathon, marathon).
- Improvement badges (10% pace improvement, personal best).
- Sports Journey Score: a composite score (0-1000) based on consistency, improvement, milestones, and event participation.
- Levels: Rookie → Amateur → Intermediate → Advanced → Elite.
- Badges are showcased on the user's profile.

### 6. Events Calendar
- Calendar view showing upcoming sports events in India.
- User can click a date to see all events on that day.
- Event detail page with registration link.
- User can set an event as a goal → AI generates a training plan targeting that event.
- Brands/sponsors can upload their own events (self-serve portal). For now, this is mockup data since it's not a main feature.
- Monthly mini-events sponsored by brands/athletes, hosted on the platform.

### 7. AI Chatbot (Sports Coach)
- Dedicated chat section.
- AI has full context: user profile, training plan, recent activities, diet adherence, health conditions.
- Responses are specific to the user's sport and personalized to their data.
- AI is encouraging but honest. If a user asks for something dangerous (extreme fasting, overtraining for a close deadline), AI refuses and explains why.
- Example: if a user sets a goal for a 10km marathon in 10-15 days and is an absolute beginner, AI will NOT create an extremely intense plan. Instead, it will create a safe plan to help them complete the event, and explain why they won't be competitive in such a short timeframe.

### 8. News Section
News comes from two sources:
1. **RSS feeds** from sports news sites (ESPN India, The Hindu Sports, Olympics.com, etc.)
2. **AI-generated summaries** from web scraping — these have proper HTML/CSS formatting and a small **"AI"** label/badge so users can clearly distinguish AI-written content from original journalism.

Users can filter news by sport tags, bookmark articles, and customize which sports appear in their news feed.

### 9. On-Ground AI Coach (Pose Analysis)
Uses MediaPipe in the browser for real-time pose detection. Two modes:

**Live Mode (Indoor / Treadmill only):**
- User opens Coach Mode, grants camera access.
- Camera feed shows skeleton overlay with green (correct) and red (error) lines.
- Real-time voice feedback via Web Speech API ("straighten your back", "reduce leg gap").
- Clearly labeled as **"Best for indoor/treadmill use"** — running outdoors makes full-body tracking nearly impossible.

**Record & Analyze Mode (Async):**
- User records a video in-browser by placing their phone so their full body is captured.
- MediaPipe processes the video frame-by-frame, entirely client-side.
- User can leave and come back to check results.
- Results show a timeline of errors and corrections.

**Privacy:** Video is NEVER stored in any database. Only analysis metadata (joint angles, timestamps, scores) is saved to the server.

### 10. Behavior Tracking
- The system tracks user behavior: skipped trainings, inconsistency, missed diet goals, broken streaks.
- AI uses this data to re-schedule plans and warn about consequences.
- Example: "You've skipped 3 sessions this week. At this rate, you won't be ready for the upcoming 10K event. Let's adjust your plan."

### 11. Diet & Health Management
- AI handles diet planning based on the user's sport, body type, goals, and health conditions.
- Tracks water intake, meal adherence.
- If the user fails to follow the diet, AI re-tunes it.
- AI also ensures proper rest days are included — no overtraining.

### 12. Reports
- Weekly, monthly, and yearly reports in brief.
- Key improvement areas and recurring mistakes.
- Progress toward goals.

### 13. Leaderboards
- **Opt-in only** — users are NOT on the leaderboard by default.
- **Anonymous mode** — users can appear without their real name.
- **Age-group segmentation** — separate boards for different age brackets.
- Dynamic leaderboards that shift based on interests (sport-specific).
- Common leaderboards for top performers at state, country, and world levels.

---

## Sports Supported

Phase 1 focuses on **Athletics only**:
- **Marathon / Half Marathon**
- **Sprint:** 100m, 200m, 400m
- **Mid-distance:** 800m, 1500m, 3000m, 5000m, 10000m
- **Throwing:** Shot Put, Javelin, Discus
- **Jumping:** Long Jump, High Jump

Phase 2 adds **Badminton** and **Table Tennis** with their respective sub-sports.

---

## UX Principles

- Not everything should be preloaded — only load what the user requests (lazy loading, pagination, infinite scroll).
- Mobile-first: design for phone screens, then scale up.
- Simple, smooth, energetic, and clean UI.
- No heavy dark colors — light backgrounds with vibrant sport-themed accents.
- Proper user flow, logical item placement, easy navigation.
- Glassmorphism aesthetic: frosted glass cards, soft shadows, generous border radii.

---

## Test Case (User Flow)

1. User visits the site → sees landing page.
2. Clicks "Get Started" → signs up (Google or email/password).
3. System takes them through onboarding: personal info → BMI calc → health → body type → sport → sub-sport → AI conversation → goal setting.
4. AI generates profile + training plan → user enters dashboard.
5. First-time tutorial overlay guides them through each section.
6. User explores: personalized feed, GPS tracker, AI coach chat, events calendar, news, pose analysis, badges, reports, leaderboards.
