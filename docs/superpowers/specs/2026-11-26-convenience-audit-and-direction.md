# Convenience audit and new direction (26 November 2026)

The owner's report: tracking food is not convenient, adding yesterday's food is hard, the dashboard tiles
do not lead to the food behind them, steps are not real, and the workouts cannot be changed. This is an
audit of the code as it is on `main` (7b51c09), done by using the app at phone width and reading the code
behind each step, followed by the direction the next work takes.

## How it was audited

- Built `main` and drove it in a 393 px wide browser, tapping through real tasks and counting every tap
  and every piece of typing.
- Searched the food database for what the owner actually eats (chicken tenders, wholemeal bread, butter,
  parmesan, banana, Nutella, donut, oats porridge, flat white, kebab, biryani, roti, eggs, rice).
- Read the code each screen runs: `state.ts`, `logic.ts`, `views/today.ts`, `views/quick.ts`,
  `views/food.ts`, `views/edit.ts`, `views/foodlog.ts`, `views/train.ts`, `data/workouts.ts`, `ai.ts`.

## The root cause

The app started as one person's fixed plan: a set diet and a four-session gym rotation. Everything was
modelled as "here is the plan, tick it off". Logging what you really ate, and doing anything other than
the set workout, were added later as side doors. The reference app is the opposite: it starts from what
you did, and everything you logged stays easy to reach and change.

Three habits in how the work was done made it worse:

1. Features were added one request at a time (edit sheet, food log, dashboard tiles) without redoing the
   flows around them. The pieces exist but are not joined up.
2. Checks proved that screens work and fit (252 tests, emulator runs), never how many steps a normal day
   of tracking takes. Nothing measured convenience.
3. The two things that make the reference app feel effortless, AI entry and real step counts, were put
   off: AI logging waits for sign-in and billing, and steps were never built.

## Findings

### Food logging

| # | What happens | Why (code) |
|---|---|---|
| L1 | Each meal on Today leads with a prescribed plan meal. Your own food is the third button, "Other food". | `mealRow()` in `views/today.ts` renders the plan first when `prefs.plan` is on. The switch to turn it off is on the Meals tab. |
| L2 | The log sheet has no day control. It logs to whichever day Today is showing, and says so only in small text. To add yesterday's food you must first know to tap the day circle. The strip shows 7 days. | `openLog(slot, date)` takes the day from `logDay()`; `views/food.ts` has meal chips but no date. |
| L3 | A meal is not a thing. Chicken, bread and butter eaten together become three loose entries with no name. They cannot be edited together, saved or logged again as one. | `Entry` is one food. Only plan meals carry `items`. |
| L4 | The two fastest ways to log, Snap a meal and Describe meal, are two of the six tiles on the plus menu and both open a Pro page with a disabled button. | `aiReady()` in `ai.ts` stays false until sign-in and Play Billing exist. The screens and the server function are built. |
| L5 | Search shows raw database rows: six near-identical "chicken tenders" lines, a default amount of one piece (17 g, 41 kcal), and the + adds that default. "donut" and "flat white" find nothing. No favourites and no most-used list. | `foodRow()` lists matches as stored. No synonyms, no ranking by use, no memory of the amount used last time. |
| L6 | Repeating is weak. "Same as yesterday" shows only for an empty meal whose slot had food the day before. There is no "copy the whole day" and no "copy this meal to another day". | `mealRow()` builds the link for one slot only. |
| L7 | Editing works but is hidden. You reach it by tapping the food's name. The food log is a small text link beside "Meals". | No entry point from the calorie card or the tiles. |

Measured: adding yesterday's lunch of three foods took 8 taps and 6 pieces of typing, after first finding
the day circle. In the reference app it is one photo or one sentence, then a check.

### Dashboard and detail

| # | What happens | Why (code) |
|---|---|---|
| I1 | The Macros and Nutrients tiles open one sheet of bars. No food, no history, nothing to tap. | Sheet `nutrition` in `views/today.ts` renders targets only. |
| I2 | The calorie card does nothing when tapped. | `heroHtml()` has no action. |
| I3 | History charts live on the Progress tab, apart from the food that made the numbers. | `views/progress.ts` is separate from the logs. |

### Steps

| # | What happens | Why (code) |
|---|---|---|
| S1 | Steps is a yes or no tick against a fixed 10,000. No number, no goal, nothing read from the phone. | `DayLog.steps?: 0 \| 1`. No native step code exists. |

### Training

| # | What happens | Why (code) |
|---|---|---|
| T1 | The programme is fixed in code: four sessions with set exercises. | `EX`, `PROG` and `ORDER` in `data/workouts.ts` are constants. `Session.day` must be one of the four keys. |
| T2 | During a workout the only choices are "How to do it", "Add set", "Finish" and "Discard". No swap, skip, remove or add. | `views/train.ts` has no other actions. |
| T3 | Nothing else counts. A walk, a run, cricket, badminton or a home workout cannot be logged, so the week shows "0 of 4". | `Session` only describes the four gym sessions. |
| T4 | A finished workout cannot be opened, corrected or deleted. | Progress lists sessions with no actions. |

### What is already good and stays

- The edit sheet (amount, each item of a plan meal, calories and macros, meal, date, time, log again, delete).
- The day switcher and the food log.
- The food database itself: most everyday foods are found.
- Offline first storage, the test suite and the emulator check.

## Direction

One rule for all of it: **start from what the person did, and keep everything they logged one tap from
being changed.** The plan and the programme become suggestions you can take, not the frame.

Each step is its own small PR. Each one is checked by a script that performs the real task and counts
taps, so "more convenient" is a number that must go down, not an opinion.

1. **Join up what exists.** Day control inside the log sheet (Today, Yesterday, any date). Calorie card
   opens the food log. Macros and Nutrients show the food behind the numbers, each one tap from editing,
   with "Add food" for that day.
2. **Log-first food.** The log sheet opens on recent and most-used foods and saved meals. Foods added
   together become one meal that can be named, edited item by item, saved and logged again. Copy a meal
   or a whole day to another day. Search tidied: near-duplicates merged, the last amount remembered,
   common words understood.
3. **Detail pages.** Calories, Macros and Nutrients each get a page: chart over 1 week, 1 month, 3 months,
   pick the nutrient, food by day underneath.
4. **Real steps.** Read steps from Health Connect, which on Android 14 and later counts from the phone
   itself and also takes in watches and other apps. Show the number against a goal you set. Typing a
   number stays as the fallback. Needs one permission (read steps), a line in the privacy policy and
   the health declaration in Play Console when the app is uploaded.
5. **Flexible training.** In a workout: swap an exercise for another that works the same muscles, skip,
   remove, add any exercise. Edit the programme: change exercises, sets and reps, rename, add or remove
   sessions, make your own. Log other activity (walk, run, sport, home workout) so it counts for the week.
   Open, fix or delete a past workout.
6. **AI logging for the owner's own build.** A tester switch so describe and photo logging work on his
   phone once the DeepSeek key is in Supabase, without waiting for sign-in and billing.

## Decisions that are the owner's

- **Plan on Today.** Proposed: meals lead with "Log breakfast" and offer the plan meal as a one-tap
  suggestion beside it, instead of the plan leading.
- **Steps through Health Connect.** Adds a health permission and a Play Console declaration.
- **AI logging for his own build now.** Needs his DeepSeek key in Supabase secrets.

## Not changing

- The data stays on the phone first. Every change to saved data keeps a `migrate()` path and a test.
- Calorie floors, plain English copy and the existing design stay as they are.
