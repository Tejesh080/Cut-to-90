# Daily AI Calorie & Workout Tracker

A free, private, offline-first fat-loss app. Log any food and see its calories, macros and 20+ vitamins and minerals, follow a 4-day strength program with technique videos, and track your weight trend. No account, no ads, no cookies: your data stays on your phone.

<p>
<img src="docs/screenshots/01-today.png" width="260" alt="Today: calories left, protein ring, the week strip, macros and nutrients">
<img src="docs/screenshots/03-log-food.png" width="260" alt="Logging dinner: searching paneer, with Indian dishes and a one-tap add">
<img src="docs/screenshots/10-workout.png" width="260" alt="A workout: last time, plates for each side, reps left and the rest timer">
</p>

More screens, in light and dark mode: [docs/screenshots](docs/screenshots/README.md).

## Features

**Eat your way, not the plan's way**
- Search 12,318 foods from USDA FoodData Central, including dishes like dal, roti, biryani, dosa and idli, plus 12 home-style Indian recipes worked out from USDA ingredients (rajma, chole, poha, khichdi, butter chicken and more).
- Enter any amount in grams or tap a portion ("1 medium roti", "1 cup"). Calories, protein, carbs, fat and 25 micronutrients update as you type.
- Scan a barcode (Chrome on Android) or type it in, and nutrition comes from Open Food Facts.
- Add your own foods from a nutrition label (per 100 g or per serving), or quick-add calories.
- Australian, British and Indian words work: yoghurt, capsicum, mince, chapati, dahl, curd, atta.
- The built-in high-protein meal plan is optional: each meal can be ticked off, swapped for another, skipped, or switched off entirely.

**Targets that fit you**
- Daily calories from Mifflin-St Jeor and your activity, with a deficit for 0.25 to 1 kg a week; protein at 2 g per kg of goal weight.
- Vitamins and minerals measured against the Australian and New Zealand Nutrient Reference Values for your age and sex, with sodium and saturated fat as ceilings.

**Train**
- Upper/lower 4-day rotation (Upper A, Lower A, Upper B, Lower B) with weight and rep logging, last-session prefill, progression hints and a rest timer.
- Technique videos play inside the app; start and end position photos work offline.

**Progress and budget**
- Daily weigh-ins with a 7-day average trend line, weekly rate, projected goal date and a stall alert.
- 14-day calorie and protein history; estimated 1 rep max for the main lifts.
- Weekly shopping list (Adelaide ALDI, Coles and Woolworths starter list) with editable prices and a live weekly total.

**App quality**
- Installable PWA that works offline after the first visit (service worker caches the app and food database).
- Data stored in IndexedDB on the device; backup to a file and restore; delete everything from Settings.
- Anonymous, cookie-free page-view counts with Vercel Web Analytics (screen names only).
- Security headers and a strict content security policy (`vercel.json`).
- Light and dark themes, 44 px touch targets, keyboard and screen reader labels.

## Do I need an AI API for nutrition?

No. The numbers come from a nutrient database, which is free, accurate, instant and works offline. An LLM is only worth adding for messy free text like "a bowl of biryani and two rotis", and then it should only split the meal into foods and grams while the database supplies the numbers, never invent them. That would need a small server function to keep the API key private. See the roadmap.

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (targets, search, nutrient maths, weight trend)
npm run build      # production build in dist/
npm run preview    # serve the build, service worker included
```

Node 20 or newer.

## Project structure

```
index.html            app shell
public/
  foods.json          generated food database (12,318 foods x 29 nutrients per 100 g)
  sw.js               offline cache
  manifest.webmanifest, icons/, demos/ (exercise photos), privacy.html
src/
  main.ts             boot, event delegation
  app.ts              state holder, router, render, sheet, toast
  state.ts            types, IndexedDB storage, migrations
  foods.ts            database loading, search ranking, Open Food Facts mapping
  nutrients.ts        nutrient list, energy and macro targets, NRV micronutrient targets
  logic.ts, trend.ts  food log and weight-trend logic
  data/               meal plan (generated), workouts, shopping list
  views/              today, food (log sheet), meals, train, progress, shop, settings and onboarding
scripts/
  fetch_usda.sh       downloads the USDA source data
  build_foods.py      builds public/foods.json (adds the home recipes)
  build_plan.py       builds src/data/plan.json with nutrients for every planned meal
tests/core.test.ts
docs/                 Play Store guide, privacy policy, screenshots
```

## Rebuilding the food data

```bash
./scripts/fetch_usda.sh   # into data/usda/ (git-ignored)
npm run data              # regenerates public/foods.json and src/data/plan.json
```

To change the meal plan, edit `PLAN` in `scripts/build_plan.py` and run `npm run data`.

## Deploying

The `Deploy to GitHub Pages` workflow builds and publishes `dist/` on every push to `main` once Pages is set up: in the repo settings, set Pages source to **GitHub Actions**, then add a repository variable `DEPLOY_PAGES` = `true`. GitHub Pages needs a public repo or a paid plan for private repos; Cloudflare Pages, Netlify and Vercel host private repos for free. Any static host works because all paths are relative.

## Publishing on Google Play

See [docs/PLAY_STORE.md](docs/PLAY_STORE.md) for the full checklist (hosting, Trusted Web Activity with Bubblewrap, Digital Asset Links, Health apps declaration, Data safety, the 12-tester closed test).

## Roadmap

- AI meal parsing ("2 rotis and dal") through a server function, using the database for the numbers.
- Optional cloud sync and accounts (for example Supabase) so data follows you between phones.
- Health Connect steps and weight import via a Capacitor build.
- Australian Food Composition Database (FSANZ) for Australian staples and brands.
- Reminders to log meals and weigh in.

## Data and credits

- Food data: [USDA FoodData Central](https://fdc.nal.usda.gov/) SR Legacy and FNDDS 2021 to 2023 (public domain, CC0).
- Indian dishes: [Indian Nutrient Databank](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-) (Vijayakumar A, Dubasi HB, Awasthi A, Jaacks LM. Curr Dev Nutr 2024;8(7):103790). 848 of its 1,014 recipes; deep-fried dishes that count all the frying oil and dishes whose energy does not match their macros are left out. Permission for commercial use is being requested from the authors.
- Barcode data: [Open Food Facts](https://world.openfoodfacts.org/) (Open Database Licence).
- Exercise photos: [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) (public domain).
- Technique videos are embedded from YouTube and belong to their creators.
- Nutrient targets: ICMR-NIN 2020 Nutrient Requirements for Indians (RDA and EAR); general adult values where ICMR-NIN gives none.
- Fonts: Barlow and Barlow Condensed (SIL Open Font Licence), self-hosted.

Cut to 90 gives general fitness and wellness information. It is not a medical device and not medical advice.
