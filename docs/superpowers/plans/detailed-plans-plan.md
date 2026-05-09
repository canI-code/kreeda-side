# Detailed Plans & Dashboard Redesign Plan

## Task 1: Detailed AI Prompts
Update `src/agents/index.ts`:
- Modify the `generateTrainingPlan` system prompt to strongly enforce highly detailed output (exact distances, paces, specific strength exercises like "3x10 squats").
- Ensure the JSON schema asks for a detailed `description` field for each day.

## Task 2: Backend Support for Quitting Plans
Update `src/routes/plan.ts`:
- Add `POST /api/plan/:id/quit` endpoint.
- It should set `active: 0` and `status: 'quitted'` on the specific `training_plans` document.
- Update `GET /dashboard` to also return quitted plans (or ensure the frontend knows how to handle them if we want to show a history). The user said: "once quited it will be disabled and will see just overview card". Let's fetch all plans (active + quitted) or just add a `status` field.

## Task 3: Frontend Route Definitions
Update `public/static/app.js`:
- Add `#/long-term-goal` and `#/short-goals` to the routing logic.
- Add `render_long_term_goal` and `render_short_goals` functions.

## Task 4: Restructure Dashboard (Feed)
Update `render_feed` in `public/static/app.js`:
- Keep Profile Banner, Quick Access Grid, and Mini Stats.
- Remove the inline rendering of detailed active plans from the feed.
- Replace it with two large overview cards:
  1. "Long-Term Journey" linking to `#/long-term-goal`
  2. "Event-Specific Plans" linking to `#/short-goals`
- Keep the `feed-list` (notifications, news) below these.

## Task 5: Implement Dedicated Goal Views
In `public/static/app.js`:
- `render_long_term_goal`: Display the detailed day-by-day plan for the long-term goal. Include a "Re-plan" button.
- `render_short_goals`: Display all event-based plans as cards. Show progress %, status (completed, pending, quitted). Add a "Quit" button for active plans.
