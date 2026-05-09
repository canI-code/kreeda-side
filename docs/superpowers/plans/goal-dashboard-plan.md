# Goal-Based Dashboard Plan

## Task 1: Backend Support for Long-Term Goal
Update `src/routes/profile.ts` to add an endpoint (e.g., `POST /api/profile/long-term-goal`) to update the user's `long_term_goal` in their profile. 

## Task 2: Backend Support for Event Goals and Independent Plans
1. In `src/routes/events.ts`, implement `POST /:id/set-goal`. This should create a document in the `goals` collection linking the user to the event.
2. In `src/routes/plan.ts`, modify `POST /generate`. Instead of deactivating *all* plans (`await col(db, 'training_plans').updateMany({ user_id: uid }, { $set: { active: 0 } })`), it should only deactivate plans for the specific `goal_id` being generated. 

## Task 3: Aggregated Dashboard Goals Endpoint & AI Warning
Create a new endpoint (e.g., in `src/routes/plan.ts` as `GET /dashboard` or similar, maybe `GET /api/plan/dashboard`) that:
1. Fetches the user's `long_term_goal` from their profile.
2. Fetches all active short-term goals (from the `goals` collection) and their corresponding active `training_plans`.
3. If the user has multiple active goals/plans, it should use the AI agent (e.g., a new function in `src/agents/index.ts`) to evaluate if the user is overtraining or jeopardizing their long-term goal. If so, return a warning message.

## Task 4: Frontend Dashboard Implementation
Update `render_feed` in `public/static/app.js`:
1. Below the visual statistics (`#feed-stats`), add a "Long-Term Goal" section. If not set, allow the user to set it inline.
2. Below that, add a "Short-Term Event Goals" section. This will render the goals and their specific plans returned from the endpoint in Task 3.
3. Display the AI warning prominently if the backend returns one.
4. Ensure the old "Personalized Feed" (notifications/news) is still visible below these goal sections as requested ("and then below them user should see his statistics..."). Actually, the user wants: "Personalized Feed content that is comming undert this... is actually notification data and not personalised feed. I ment that user will get to see his plans that AI generated based on the events he set as goal. there will be two diffrent plan sections. one is user's end goal area... and next short goals...". This means we should *replace* the old feed-list with the Goals layout, or at least feature the goals prominently as the "Feed".