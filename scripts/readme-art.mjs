// The README banner (light and dark) and the GitHub social preview, made from the app's own screenshots in the
// Warm Paper colours. Retake the screenshots first (scripts/screenshots.mjs), then:
//
//   node scripts/readme-art.mjs
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found). Writes
// docs/readme/hero-light.png, hero-dark.png (2560 x 1280) and social-preview.png (1280 x 640, for the repository's
// Settings, Social preview). The text uses Inter, so have it installed for a true likeness.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHOTS = 'docs/screenshots';
const OUT = 'docs/readme';
mkdirSync(OUT, { recursive: true });
const img = (f) => `data:image/png;base64,${readFileSync(`${SHOTS}/${f}.png`).toString('base64')}`;
const mark = readFileSync('public/icons/favicon.svg', 'utf8');

// The theme tokens from src/styles.css; the phone frame is ink in light mode and a lifted grey in dark mode.
const T = {
  light: { bg: '#F7F6F1', card: '#FFFFFF', ink: '#29281E', mute: '#6B6A62', line: '#E2E1DA', pro: '#568876', eaten: '#E0A575', amber: '#C17E58', frame: '#29281E', shade: '.35' },
  dark: { bg: '#141412', card: '#1E1E1B', ink: '#EDECE5', mute: '#A9A89F', line: 'rgba(255,255,255,.11)', pro: '#7DB39E', eaten: '#E9B285', amber: '#DB9A72', frame: '#3A3A34', shade: '.9' },
};
const SUB = 'A free fat-loss tracker. Log food with its vitamins and minerals, follow a strength programme you can change, and watch your weight trend.';
const CHIPS = [['13,000+ foods', 'eaten'], ['29 nutrients', 'pro'], ['Works offline', 'amber']];

function page(theme, phones, w = 1280, h = 640) {
  const c = T[theme];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}
  body{width:${w}px;height:${h}px;background:${c.bg};font-family:Inter,system-ui,sans-serif;color:${c.ink};overflow:hidden;position:relative;font-feature-settings:"cv02","cv03","cv04","cv11"}
  .l{position:absolute;left:72px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center;gap:22px}
  .brand{display:flex;align-items:center;gap:16px}
  .brand svg{width:64px;height:64px;border-radius:15px}
  .brand span{display:flex;flex-direction:column;gap:2px}
  .brand b{font-size:30px;font-weight:700;letter-spacing:-.02em}
  .brand small{font-size:16px;font-weight:500;color:${c.mute}}
  h1{font-size:52px;line-height:1.06;font-weight:700;letter-spacing:-.035em}
  h1 span{color:color-mix(in srgb, ${c.pro} 75%, ${c.ink})}
  p{font-size:20px;line-height:1.45;color:${c.mute};max-width:500px}
  .chips{display:flex;flex-wrap:wrap;gap:10px}
  .chip{display:flex;align-items:center;gap:8px;padding:9px 15px;border-radius:999px;background:${c.card};border:1px solid ${c.line};font-size:16px;font-weight:600}
  .chip i{width:10px;height:10px;border-radius:50%}
  .ph{position:absolute;width:250px;height:500px;border-radius:38px;background:${c.frame};padding:9px;box-shadow:0 30px 60px -30px rgba(0,0,0,${c.shade})}
  /* The screenshots have no status bar, so a 20 px strip, filled with each screenshot's own top rows stretched, keeps
     the first line of text clear of the rounded corner. */
  .ph img{width:100%;height:100%;border-radius:30px;display:block;object-fit:cover;object-position:top;padding-top:20px;background:var(--top) top/100% 4320px no-repeat}
  .p0{left:${w - 655}px;top:${h / 2 - 216}px;transform:rotate(-4deg)}
  .p1{left:${w - 450}px;top:${h / 2 - 256}px;z-index:2}
  .p2{left:${w - 272}px;top:${h / 2 - 204}px;transform:rotate(4deg)}
  </style></head><body>
  <div class="l">
    <div class="brand">${mark}<span><b>Cals and Reps</b><small>Daily AI calories and workouts tracker</small></span></div>
    <h1>Every nutrient.<br><span>Every set.</span></h1>
    <p>${SUB}</p>
    <div class="chips">${CHIPS.map(([t, col]) => `<span class="chip"><i style="background:${c[col]}"></i>${t}</span>`).join('')}</div>
  </div>
  ${phones.map((f, i) => `<div class="ph p${i}" style="--top:url(${img(f)})"><img src="${img(f)}"></div>`).join('')}
  </body></html>`;
}

const JOBS = [
  ['hero-light', 'light', ['01-today', '03-log-food', '10-workout'], 2],
  ['hero-dark', 'dark', ['14-today-dark', '16-log-food-dark', '15-workout-dark'], 2],
  ['social-preview', 'light', ['01-today', '03-log-food', '10-workout'], 1],
];
const browser = await chromium.launch();
for (const [name, theme, phones, scale] of JOBS) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: scale });
  const p = await ctx.newPage();
  await p.setContent(page(theme, phones));
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`saved ${OUT}/${name}.png`);
  await ctx.close();
}
await browser.close();
