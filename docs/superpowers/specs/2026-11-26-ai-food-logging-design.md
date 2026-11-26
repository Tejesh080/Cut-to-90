# AI food logging

Status: built 26 November 2026, switched off until Google sign-in and Play Billing exist. Implements the AI part of `2026-11-24-india-launch-design.md` (Pro only, daily cap, nothing personal sent to the AI provider).

## What the user does
1. Quick Add, then **Describe meal** (type it) or **Snap a meal** (camera or gallery, with an optional note such as "cooked in ghee").
2. A short "Reading your meal" state.
3. **Check and save**: each food with its database match, a portion stepper, kcal and protein, a remove button, and a flag on items the AI was unsure about. Totals at the top, meal chips, then "Add N to lunch".
4. Any failure (offline, not Pro, daily limit, provider down) explains itself and offers search instead.

## How it works
- The AI only names foods and portions. `matchFood()` in `src/ai.ts` looks each one up in our own database (INDB, USDA, home recipes, the user's foods) and keeps a hit only when its energy density is believable next to the AI's estimate: 0.6 to 1.7 times for the whole dish name, 0.7 to 1.4 times when it has to fall back to single words. Specific words go before generic ones (the "jeera" in "jeera rice", the "paneer" in "paneer butter masala"). Matched items get full micronutrients. Unmatched items are saved like a quick add with the AI's calories and macros.
- Model: DeepSeek `deepseek-flash`, which takes text and images. Text requests use JSON output mode. Answers go through `sanitizeReply()`, which drops malformed items, clamps numbers, strips markup and caps at 12 items.
- `supabase/functions/ai-food/sanitize.ts` holds the prompt, the input limits and the cleaning. It is shared by the Edge Function and the app, so both apply the same rules.
- Photos are shrunk on the phone to 1024 px JPEG before upload. Input limits: 500 characters, about 1.5 MB of image, JPEG, PNG or WebP only.

## Server
- Edge Function `ai-food`:
  - checks the user is signed in
  - calls `ai_take(user, cap)` with the service role, which checks Pro and takes one use from today's allowance (India date)
  - calls DeepSeek with a 25 second timeout
  - gives the use back with `ai_refund` if the provider fails
- Tables `entitlements` (Pro until when, written only by billing) and `ai_usage` (uses per user per day). Row level security lets users read only their own rows. Nobody writes from the app, and the app cannot call `ai_take` or `ai_refund`.
- Secrets live in Supabase, never in the app: `DEEPSEEK_API_KEY`, and optionally `AI_DAILY_CAP` (default 30).
- Privacy: only the meal text or photo goes to DeepSeek, never a name, email, user id or body data. The privacy policy must name DeepSeek as a processor before this goes live.

## Switching it on
1. Apply `supabase/migrations/20261126000000_ai.sql` and deploy `supabase/functions/ai-food`.
2. The owner adds `DEEPSEEK_API_KEY` in Supabase (Project settings, Edge Functions, Secrets).
3. Once sign-in exists, call `setAiTransport(httpTransport(<project url>/functions/v1/ai-food, getAccessToken))`.
4. Once Play Billing exists, its verification writes `entitlements.pro_until`.
5. Update the privacy policy and the Play data safety form (photos and text sent for processing, not stored).

Demo builds (`VITE_AI_DEMO=1`) open the screens with a labelled sample answer, for design review only.
