# Weekly check-in, design (short)

Built 26 November 2026 under Shivam's standing instruction to keep building; flagged to him in chat.

## Intent

Most people stall on a cut and don't know whether to eat less, log better or wait. A weekly look at the last 7 full days, with at most one small, safe suggestion, keeps the target honest without the user doing the maths.

## What it shows

A card at the top of Progress once there is at least a week of history (a food log or weigh-in on or before the first day of the week checked):

- days logged out of 7, average kcal on logged days against the target, days at 90% or more of the protein target, workouts against planned gym days (a tick on tiles that met the bar)
- the 7-day weight average and its change on the week before
- one piece of advice, first match wins:
  1. fewer than 4 days logged: log more first
  2. average more than 10% over target: hit the target before changing it
  3. the check-in changed the target less than 14 days ago: wait
  4. losing faster than 1.2 kg a week: offer to raise the target by 150 kcal
  5. 7-day average moved less than 0.2 kg in 3 weeks: offer to lower it by 150 kcal, never under the floor (1500 men, 1200 women); at the floor, suggest more walking and weighing portions instead
  6. otherwise: on track

## Constraints

- No medical claims; the copy suggests, the user taps to apply.
- Applying sets custom targets: protein and fibre kept, fat 25% of energy, carbs the rest. Settings can recalculate at any time.
- `prefs.adjusted` (optional ISO date) records the change for the 14-day wait. Old saves load without it.
- The weigh-in card's stall and fast-loss warnings are hidden while the check-in shows, so the advice isn't given twice.

## Approaches considered

- Automatic target changes (MacroFactor style): rejected for version 1; a silent change to calories is a bigger trust ask than a suggestion.
- Advice only, no button: rejected; the one-tap change is the useful part.
- One card with one suggestion (chosen).
