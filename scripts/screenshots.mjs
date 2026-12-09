// Screenshots of the current app for the README, docs/screenshots and the store listing. Builds a believable sample
// account from the real food database (a 29-year-old veg user five weeks into a cut: two weeks of Indian meals,
// three weeks of workouts, daily weigh-ins, water and steps), then drives the app in Chromium at phone size, in
// India's time zone at 7:40 pm, and saves 1080 x 2160 PNGs (Play accepts up to 2:1).
//
//   npm run build && npx vite preview --port 4173 &
//   node scripts/screenshots.mjs [http://localhost:4173]
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found). Writes
// docs/screenshots/*.png and docs/screenshots/README.md. Retake the set after any visible design change.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:4173';
const OUT = 'docs/screenshots';
const TZ = 'Asia/Kolkata';

// ---------- the sample account ----------
const db = JSON.parse(readFileSync('public/foods.json', 'utf8'));
const rows = new Map(db.f.map((r) => [String(r[0]), r]));
function food(id) {
  const r = rows.get(String(id));
  if (!r) throw new Error(`Food ${id} is no longer in public/foods.json: pick another for the sample meals`);
  const [fid, name, src, v, portions, tags] = r;
  const f = { id: fid, name, src, v, portions: portions.slice(0, 4) };
  if (tags) {
    f.diet = tags[0];
    if (tags.includes('j')) f.jain = true;
  }
  return f;
}
const forGrams = (f, g) => f.v.map((x) => (x == null ? null : (x * g) / 100));

// Workouts come from the built-in programme, read from its source so the sample never drifts from the app.
const wsrc = readFileSync('src/data/workouts.ts', 'utf8');
const literal = (name, end) => {
  const start = wsrc.indexOf('= {', wsrc.indexOf(`export const ${name}`)) + 2;
  return wsrc.slice(start, wsrc.indexOf(end, start) + 1);
};
const PROG = Function(`return ${literal('PROG', '};')}`)();
const ORDER = Function(`return ${wsrc.match(/export const ORDER = (\[[^\]]*\])/)[1]}`)();

const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const at = (d, hm) => Date.parse(`${d}T${hm}:00+05:30`);
const weekday = (d) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 is Monday, as in the app
const wobble = (n) => Math.sin(n * 12.9898) * 0.5; // the same "random" numbers on every run

// [meal, food id, grams, time]: a veg cut at about 2,200 kcal and 120 to 160 g protein, mostly from paneer, Greek
// yogurt, dal and sprouts.
const POHA = 9000002, CHAI = 9000009, ROTI = 'i-ASC096', DAL = 9000012, MOONG = 9000013, RAJMA = 9000000, RICE = 2708402, BHURJI = 9000017,
  PALAK = 2709631, IDLI = 'i-ASC144', SAMBAR = 'i-ASC167', PANEER = 'n-L003', GREEK = 2705423, PCHEELA = 'i-BFP047', MCHEELA = 'i-BFP046', SPROUTS = 2709871;
const DAYS = [
  [['b', PCHEELA, 212, '08:10'], ['b', CHAI, 150, '08:15'], ['l', ROTI, 72, '13:20'], ['l', DAL, 200, '13:20'], ['l', BHURJI, 150, '13:20'], ['l', GREEK, 300, '13:25'], ['s', SPROUTS, 115, '17:05'], ['d', PANEER, 120, '20:30'], ['d', PALAK, 200, '20:30'], ['d', ROTI, 72, '20:30']],
  [['b', IDLI, 100, '08:30'], ['b', SAMBAR, 257, '08:30'], ['b', GREEK, 300, '08:35'], ['l', RAJMA, 250, '13:10'], ['l', RICE, 120, '13:10'], ['l', PANEER, 120, '13:10'], ['s', CHAI, 150, '17:00'], ['d', MCHEELA, 227, '20:15'], ['d', BHURJI, 150, '20:15'], ['d', GREEK, 150, '20:20']],
  [['b', PCHEELA, 212, '08:00'], ['b', GREEK, 200, '08:05'], ['l', ROTI, 72, '13:30'], ['l', DAL, 200, '13:30'], ['l', PANEER, 150, '13:30'], ['l', GREEK, 250, '13:35'], ['s', SPROUTS, 115, '16:45'], ['d', PALAK, 200, '20:40'], ['d', ROTI, 72, '20:40'], ['d', BHURJI, 150, '20:40']],
  [['b', POHA, 200, '08:00'], ['b', GREEK, 300, '08:05'], ['b', CHAI, 150, '08:05'], ['l', ROTI, 72, '13:30'], ['l', MOONG, 200, '13:30'], ['l', PANEER, 150, '13:30'], ['s', SPROUTS, 115, '16:45'], ['d', DAL, 200, '20:40'], ['d', RICE, 100, '20:40'], ['d', BHURJI, 150, '20:40']],
];
// Today, at 7:40 pm: breakfast, lunch and a snack logged, dinner still to come.
const TODAY = [['b', PCHEELA, 212, '08:10'], ['b', CHAI, 150, '08:15'], ['l', ROTI, 72, '13:20'], ['l', DAL, 200, '13:20'], ['l', BHURJI, 100, '13:20'], ['l', GREEK, 300, '13:25'], ['s', CHAI, 150, '17:00'], ['s', SPROUTS, 115, '17:00']];

let nextBench = 0; // the bench press weight to type in the workout: last time's plus 2.5 kg
function sampleState() {
  const days = {}, used = {}, recent = [], weights = {}, lifts = {};
  let n = 0;
  const log = (d, meals) => {
    days[d] = { e: [] };
    for (const [slot, id, g, hm] of meals) {
      const f = food(id), t = at(d, hm);
      days[d].e.push({ id: `s${n++}`, slot, name: f.name, fid: f.id, g, v: forGrams(f, g), t });
      used[String(f.id)] = [(used[String(f.id)]?.[0] ?? 0) + 1, g, t];
      const i = recent.findIndex((x) => x.id === f.id);
      if (i >= 0) recent.splice(i, 1);
      recent.unshift(f);
    }
  };
  for (let k = -13; k <= -1; k++) if (k !== -5) log(addDays(today, k), DAYS[(k + 13) % DAYS.length]);
  log(today, TODAY);
  for (let k = -13; k <= 0; k++) {
    const d = addDays(today, k);
    days[d] ??= { e: [] };
    days[d].st = k === 0 ? 7820 : Math.round(8200 + wobble(k) * 5000);
    days[d].w = k === 0 ? 1750 : 2000 + Math.round(wobble(k + 3) * 2) * 250;
  }
  for (let k = -35; k <= 0; k++) if (k % 5 !== 2) weights[addDays(today, k)] = Math.round((88 - 0.1 * (35 + k) + wobble(k) * 0.7) * 10) / 10;

  // About three weeks of the 4-day rotation on Monday, Tuesday, Thursday and Friday, getting a little stronger.
  const KG = { bench: 55, row: 50, ohp: 14, pulldown: 45, lateral: 6, pushdown: 20, curl: 10, squat: 70, rdl: 60, legpress: 120, legcurl: 35, calf: 60, plank: 0, incline: 18, pullup: 0, cablerow: 45, facepull: 15, hammer: 10, deadlift: 90, bss: 12, hipthrust: 70, knee: 0 };
  const STEP = { bench: 2.5, row: 2.5, pulldown: 2.5, squat: 2.5, rdl: 2.5, legpress: 5, deadlift: 5, hipthrust: 5, cablerow: 2.5 };
  const gymDates = [];
  for (let k = -23; k <= -1; k++) if ([0, 1, 3, 4].includes(weekday(addDays(today, k)))) gymDates.push(addDays(today, k));
  // Start the rotation so the last one done was Lower B: the next is Upper A, with the barbell bench press first,
  // so the workout screen shows plates for each side and warm-ups.
  let r = (ORDER.length - (gymDates.length % ORDER.length)) % ORDER.length;
  for (const d of gymDates) {
    const day = ORDER[r % ORDER.length], times = Math.floor(r / ORDER.length);
    r++;
    const plan = PROG[day].x.map((x) => [...x]);
    const ex = {};
    for (const [key, sets, range] of plan) {
      const [lo, hi] = range.match(/\d+/g).map(Number);
      ex[key] = Array.from({ length: sets }, (_, i) => ({
        kg: KG[key] ? KG[key] + (STEP[key] ?? 0) * times : '',
        r: /s$/.test(range) ? 40 : Math.max(lo, (hi ?? lo) - (i >= 2 ? 1 : 0)),
        ok: 1,
        ...(i === 0 && !/s$/.test(range) ? { rir: 2 } : {}),
      }));
    }
    lifts[`w${d}`] = { id: `w${d}`, day, date: d, ex, plan, name: PROG[day].n, t0: at(d, '18:30'), t1: at(d, '19:35'), done: 1 };
  }
  const benches = Object.values(lifts).filter((s) => s.ex.bench).length;
  nextBench = KG.bench + STEP.bench * benches;
  return {
    v: 2,
    profile: { sex: 'm', age: 29, heightCm: 175, startKg: 88, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' },
    targets: { kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 },
    prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: 'INR', stepGoal: 10000, waterGoal: 2500 },
    days, weights, myFoods: [], recent: recent.slice(0, 30), used,
    shop: { items: [], have: {}, trim: false, checked: today },
    lifts, active: null, prep: {},
  };
}

// ---------- the screens ----------
const pause = (p, ms = 450) => p.waitForTimeout(ms);
async function go(p, hash) {
  await p.evaluate((h) => (location.hash = h), hash);
  await pause(p, 600);
  await p.evaluate(() => scrollTo(0, 0));
}
async function sheet(p, sel) {
  await p.locator(sel).first().click();
  await pause(p, 600);
}
const closeSheet = async (p) => {
  await p.keyboard.press('Escape');
  await pause(p);
};
async function workout(p) {
  await go(p, '#train');
  await p.locator('[data-act="start"]').first().click();
  await pause(p, 600);
  const kg = p.locator('input[data-set$="|0|kg"]').first();
  await kg.fill(String(nextBench));
  await kg.blur();
  await pause(p, 300);
  await p.locator('.chk[data-act="tickset"]').first().click();
  await pause(p, 700);
}

const SHOTS = [
  ['01-today', 'Today: calories and protein at a glance, the week strip and the day’s numbers', async (p) => go(p, '#today')],
  ['02-today-meals', 'Each meal one tap from logging or changing; tonight’s plan dinner as a suggestion, then weight, steps and water', async (p) => {
    await go(p, '#today');
    await p.locator('#view li:has([data-act="logslot"][data-k="d"])').first().evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 260));
    await pause(p);
  }],
  ['03-log-food', 'Search 12,000 foods, Indian dishes first; the + logs your usual amount in one tap', async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="logslot"][data-k="d"]');
    await p.fill('#fq', 'paneer');
    await pause(p, 900);
  }],
  ['04-food-detail', 'Any food with its calories, macros and more than 20 vitamins and minerals', async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="logslot"][data-k="d"]');
    await p.fill('#fq', 'dal tadka');
    await pause(p, 900);
    await p.locator('#fres .ri:has-text("Dal tadka")').first().click();
    await pause(p, 600);
  }],
  ['05-edit-food', 'Change anything you logged: amount, nutrition, meal, day or time', async (p) => {
    await go(p, '#today');
    await sheet(p, '#view [data-act="entry"]');
  }],
  ['06-nutrients', 'Vitamins and minerals for the day against Indian (ICMR-NIN) targets', async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="nutri"][data-k="n"]');
    await p.locator('#sheet .micros').first().evaluate((el) => el.closest('.sheet-b').scrollTo(0, el.offsetTop - 140));
    await pause(p);
  }],
  ['07-food-log', 'Every day you logged, one tap from changing it', async (p) => {
    await go(p, '#today');
    await sheet(p, '.hero[data-act="foodlog"]');
  }],
  ['08-meals', 'A veg meal plan scaled to your calories, as suggestions', async (p) => go(p, '#meals')],
  ['09-train', 'A 4-day strength programme you can change, and sets per muscle this week', async (p) => go(p, '#train')],
  ['10-workout', 'In a workout: last time, plates for each side, warm-ups and the rest timer', workout],
  ['11-progress', 'A weekly check-in and your trends', async (p) => go(p, '#progress')],
  ['12-weight', 'Weight trend with the 7-day average and the date you are on pace for', async (p) => {
    await go(p, '#progress');
    await p.locator('#view .trend').first().evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 70));
    await pause(p, 700);
  }],
  ['13-shop', 'A weekly grocery list from your meal plan, in rupees', async (p) => {
    await go(p, '#shop');
    const build = p.locator('[data-act="splan"]');
    if (await build.count()) {
      await build.first().click();
      await pause(p, 600);
      for (let i = 0; i < 3; i++) await p.locator('#view .si .chk').nth(i).click();
      await p.evaluate(() => scrollTo(0, 0));
      await pause(p, 3600); // let the toast go
    }
  }],
  ['14-today-dark', 'Today in dark mode', async (p) => go(p, '#today'), 'dark'],
  ['15-workout-dark', 'A workout in dark mode', workout, 'dark'],
];

mkdirSync(OUT, { recursive: true });
const seed = JSON.stringify(sampleState());
const fixed = new Date(`${today}T19:40:00+05:30`);
// Dates as an Indian phone shows them (09/12/2026): the date box follows the browser's own language setting.
const browser = await chromium.launch({ args: ['--lang=en-IN'], env: { ...process.env, LANG: 'en_IN.UTF-8', LANGUAGE: 'en_IN' } });
const errors = [];
for (const [file, , run, theme = 'light'] of SHOTS) {
  // A fresh phone for every screen, so one screen's taps never show in the next.
  const ctx = await browser.newContext({ viewport: { width: 393, height: 786 }, deviceScaleFactor: 1080 / 393, isMobile: true, hasTouch: true, colorScheme: theme, timezoneId: TZ, locale: 'en-IN' });
  await ctx.addInitScript(
    ([s, theme]) => {
      if (!localStorage.getItem('cutto90.state')) localStorage.setItem('cutto90.state', s);
      addEventListener('DOMContentLoaded', () => (document.documentElement.dataset.theme = theme));
    },
    [seed, theme],
  );
  const p = await ctx.newPage();
  await p.clock.setFixedTime(fixed);
  p.on('pageerror', (e) => errors.push(`${file}: ${e.message}`));
  await p.goto(`${BASE}/#today`);
  await p.waitForSelector('#view .hero', { timeout: 15000 });
  await pause(p, 2500); // the food database loads in idle time
  await run(p);
  await pause(p, 400);
  await p.screenshot({ path: `${OUT}/${file}.png` });
  console.log(`saved ${OUT}/${file}.png`);
  await ctx.close();
}
await browser.close();

const gallery = SHOTS.map(([file, caption]) => `| <img src="${file}.png" width="240" alt="${caption}"> | ${caption} |`).join('\n');
writeFileSync(
  `${OUT}/README.md`,
  `# Screenshots\n\nThe current app with a sample account (a 29-year-old veg user five weeks into a cut), at phone size, 1080 x 2160. Made by \`scripts/screenshots.mjs\`; retake them after any visible design change.\n\n| Screen | What it shows |\n|---|---|\n${gallery}\n`,
);
if (errors.length) {
  console.log(`\nPage errors:\n${errors.join('\n')}`);
  process.exit(1);
}
