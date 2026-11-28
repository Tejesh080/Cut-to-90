import { emptyState } from '../illustrations';
import { S, act, go, openSheet, render, renderSheet, save, sheetView, tab, toast, view } from '../app';
import { copyEntries, dayGaps, dayLog, dayTotals, logPlanMeal, nextDay, peekDay, planDayFor, planFactor, planMeal, programme, sessionName, totals, weekLogged, trainedDays, avg7, wEntries } from '../logic';
import { dietOf, hasGap, microTargets, val, type NKey } from '../nutrients';
import { SLOTS, SLOT_NAME, type Entry, type Slot } from '../state';
import { DAYN, LOCALE, addDays, clamp, clock12, dayLabel, daysBetween, esc, fmt, nice, parseDate, plusSvg, tickSvg, today, weekStart } from '../util';
import { prepFor } from '../data/plan';
import { openLog, openSwap } from './food';
import { entryRow, pcf } from './foodlog';
import { nutrientChips, nutrientSeries } from '../foodlog';
import { openEntry } from './edit';
import { microRows } from './micro';
import { logged } from '../feedback';
import { haptic } from '../native';
import { rollDigits, tw, twAttr } from '../motion';
import { clampDay, greeting, latestWeight, nutrientRings, pendingPlan, ringOff, sparkPath, stripEnd, weekStrip } from './todaybits';
import { stepGoal, stepWeek, stepsDone, stepsOf, stepsShown } from '../steps';
import { openMealMove } from './mealmove';
import { openSteps } from './steps';
import { setWaterDay } from './water';
import { goalDate } from '../trend';
import { GLASS, mlText, waterGoal, waterOf } from '../water';
import { openSaveMeal } from './savemeal';
import { openWeight } from './weight';

// ---------- drawing ----------

const PLATES: Record<Slot, string> = {
  b: '<circle cx="25" cy="28" r="10" fill="#E9C46A"/><circle cx="22" cy="25" r="1.4" fill="#C99A3F"/><circle cx="34" cy="35" r="10" fill="#EDCB76" stroke="#FFFFFF" stroke-width="1.2"/><circle cx="36" cy="32" r="1.3" fill="#C99A3F"/><circle cx="44" cy="22" r="7" fill="#FBFAF6" stroke="#E2DDD2" stroke-width="1.2"/><path d="M14 40c3 6 9 9 15 8" fill="none" stroke="#F2D35B" stroke-width="4" stroke-linecap="round"/>',
  l: '<circle cx="22" cy="24" r="11" fill="#E7C79A"/><circle cx="26" cy="30" r="11" fill="#EBCDA3" stroke="#FFFFFF" stroke-width="1.2"/><circle cx="42" cy="25" r="9" fill="#9C5A2C"/><circle cx="40" cy="23" r="1.6" fill="#C98A52"/><circle cx="44" cy="27" r="1.6" fill="#C98A52"/><circle cx="41" cy="42" r="6.5" fill="#FBFAF6" stroke="#E2DDD2" stroke-width="1.2"/><circle cx="25" cy="44" r="3.2" fill="#8DBF5A"/><circle cx="30" cy="46" r="2.8" fill="#A6CE73"/>',
  s: '<circle cx="25" cy="27" r="11" fill="#F6F1E4" stroke="#E2DACB" stroke-width="1.4"/><circle cx="25" cy="27" r="7.5" fill="#FBF7EC"/><path d="M33 38c4-6 11-7 15-3-4 1-6 4-7 9-3-1-6-3-8-6Z" fill="#F28C38"/><path d="M28 44c4-3 10-3 13 1-4 0-6 2-8 5-2-1-4-3-5-6Z" fill="#F39A4E"/>',
  d: '<circle cx="23" cy="35" r="11" fill="#FBF8F1" stroke="#ECE6DA" stroke-width="1"/><circle cx="41" cy="24" r="9" fill="#E8A93A"/><circle cx="39" cy="22" r="2" fill="#F2C266"/><circle cx="40" cy="42" r="8" fill="#B8743A"/><circle cx="38" cy="40" r="1.8" fill="#79B04A"/><circle cx="42" cy="43" r="1.8" fill="#79B04A"/>',
};
export const plate = (s: Slot, on: boolean) =>
  `<svg class="plate${on ? '' : ' off'}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="31" r="28" fill="#FFFFFF" stroke="#E6E2D9" stroke-width="1.5"/><circle cx="32" cy="31" r="22" fill="none" stroke="#F1EEE7" stroke-width="1"/>${PLATES[s]}</svg>`;
const tick = (cls = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`.replace('<svg', `<svg class="${cls}"`);
const plus = plusSvg.replace('<svg', '<svg style="width:18px;height:18px;stroke:currentColor;stroke-width:2.4;fill:none;stroke-linecap:round"');

// ---------- which day is shown ----------
let picked: string | null = null;
/** The day Today is showing: today, unless another day was picked from the week strip or the food log. */
export const viewDay = () => clampDay(picked, today());
/** Show another day on Today (null or today's date goes back to today). */
export function showDay(d: string | null) {
  picked = d && d !== today() ? d : null;
}
/** The day newly logged food goes to: the day being looked at on Today, and today everywhere else. */
export const logDay = () => (tab === 'today' ? viewDay() : today());
// Leaving Today goes back to today, so food is never logged to an old day by accident later.
if (typeof window !== 'undefined')
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1).split('?')[0];
    if (h && h !== 'today') picked = null;
  });

function weekHtml(d: string) {
  const t = today(),
    days = weekStrip(t, stripEnd(d, t)),
    T = S.targets.kcal;
  const btns = days
    .map((w, i) => {
      const missed = !w.isToday && w.kcal === 0;
      const label = `${w.isToday ? 'Today' : nice(w.date)}, ${missed ? 'nothing logged' : fmt(w.kcal) + ' kcal'}`;
      const id = `wk${i}`;
      const cls = `${w.date === d ? 'now' : ''}${w.isToday ? ' tdy' : ''}`;
      return `<button class="${cls}" data-act="wkday" data-k="${w.date}" aria-pressed="${w.date === d}" aria-label="${label}">${w.letter}<span class="r"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="tr${missed ? ' miss' : ''}" cx="18" cy="18" r="15"/><circle class="fg${w.kcal > T * 1.05 ? ' over' : ''}" cx="18" cy="18" r="15" ${twAttr(id)} style="${tw(id, 'stroke-dashoffset', ringOff(94.25, w.kcal, T), '94.25')}"/></svg>${w.day}</span></button>`;
    })
    .join('');
  return `<div class="wk" role="group" aria-label="Pick a day">${btns}</div>`;
}

function heroHtml(k: number, p: number, isToday: boolean) {
  const T = S.targets,
    left = T.kcal - k,
    over = left < 0,
    hit = p >= T.protein;
  // Today counts down what is left; a day that is over shows what was eaten.
  const head = isToday
    ? `<small>${over ? 'Calories over' : 'Calories left'}</small>
   <span class="big num" aria-hidden="true">${rollDigits('kc', fmt(Math.abs(left)))}</span><span class="sr">${over ? 'Over by ' : ''}${fmt(Math.abs(left))} kcal</span>
   <small class="num">Eaten ${fmt(k)} of ${fmt(T.kcal)} kcal</small>`
    : `<small>Calories eaten</small>
   <span class="big num" aria-hidden="true">${rollDigits('kc', fmt(k))}</span><span class="sr">${fmt(k)} kcal eaten</span>
   <small class="num">${k ? `${fmt(Math.abs(left))} ${over ? 'over' : 'under'} your ${fmt(T.kcal)} kcal target` : 'Nothing logged this day'}</small>`;
  return `<button class="card hero" data-act="foodlog"><span class="hgo" aria-hidden="true">${chev}</span><span class="sr">Open the food log. </span>
  <div class="hl">${head}
   <div class="lg"><span><i style="--c:var(--ink)"></i>Calories</span><span><i style="--c:var(--pro)"></i>Protein</span></div></div>
  <div class="rings${hit ? ' hit' : ''}"><svg viewBox="0 0 140 140" aria-hidden="true"><circle class="t1" cx="70" cy="70" r="58"/><circle class="a a1${over ? ' over' : ''}" cx="70" cy="70" r="58" ${twAttr('rk')} style="${tw('rk', 'stroke-dashoffset', ringOff(364.42, k, T.kcal), '364.42')}"/><circle class="t2" cx="70" cy="70" r="41"/><circle class="a a2" cx="70" cy="70" r="41" ${twAttr('rp')} style="${tw('rp', 'stroke-dashoffset', ringOff(257.61, p, T.protein), '257.61')}"/></svg>
   <div class="c"><b class="num">${Math.round(p)} g</b><small>of ${T.protein} g</small></div></div></button>
  ${hit ? `<div class="hitnote" role="status">${tick()}Protein target reached${isToday ? ' for today' : ''}</div>` : ''}`;
}

/** The three macro rows with what is left or over, as shown in the Nutrition sheet. */
function macroRows(d: string) {
  const T = S.targets,
    tot = dayTotals(d),
    gaps = dayGaps(d);
  const row = (label: string, key: NKey, max: number, c: string) => {
    const x = val(tot, key),
      diff = max - x,
      gap = hasGap(gaps, key);
    const id = `m-${key}`;
    return `<div class="mrow${diff < 0 ? ' over' : ''}"><div class="mh"><span><b>${label}</b><small class="num">${diff >= 0 ? Math.round(diff) + ' g left' : Math.round(-diff) + ' g over'}</small></span><span class="of num">${gap ? 'at least ' : ''}<b>${Math.round(x)}</b> of ${max} g</span></div>
   <div class="track"><i ${twAttr(id)} style="--c:${c};${tw(id, 'width', clamp((x / (max || 1)) * 100, 0, 100).toFixed(1) + '%', '0%')}"></i></div></div>`;
  };
  return `${row('Protein', 'protein', T.protein, 'var(--pro)')}${row('Carbs', 'carbs', T.carbs, 'var(--carb)')}${row('Fat', 'fat', T.fat, 'var(--fat)')}`;
}

// Macros and Nutrients each open the numbers for the day with the food behind them underneath:
// tap a food to change it, or add one for that day.
let nutriMode: 'm' | 'n' = 'm';
// The chart at the top of each sheet: which nutrient, and over a week, a month or three months.
let nRange: 7 | 30 | 90 = 7;
const nKey: Record<'m' | 'n', NKey> = { m: 'protein', n: 'fibre' };
const NKEYSETS: Record<'m' | 'n', [NKey, string, string][]> = {
  m: [['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']],
  n: [['fibre', 'Fibre', 'g'], ['sugar', 'Sugar', 'g'], ['satfat', 'Sat fat', 'g'], ['sodium', 'Sodium', 'mg']],
};
/** What to aim for with a nutrient, and whether it is a target to reach or a limit to stay under. */
function aimFor(key: NKey): { v: number; limit: boolean } | null {
  const T = S.targets;
  if (key === 'kcal') return { v: T.kcal, limit: false };
  if (key === 'protein') return { v: T.protein, limit: false };
  if (key === 'carbs') return { v: T.carbs, limit: false };
  if (key === 'fat') return { v: T.fat, limit: false };
  const m = S.profile ? microTargets(S.profile, T.kcal).find((x) => x.key === key) : null;
  return m && m.kind !== 'info' ? { v: m.v, limit: m.kind === 'max' } : null;
}
/** The chart card: average, bars for each day (or week), a line at the target, and the two switches. */
function trendCard(mode: 'm' | 'n') {
  const t = today(),
    key = nKey[mode],
    [, label, unit] = NKEYSETS[mode].find((k) => k[0] === key)!,
    s = nutrientSeries(key, nRange, t),
    aim = aimFor(key);
  const top = Math.max(aim?.v ?? 0, ...s.pts.map((p) => p.v ?? 0)) * 1.08 || 1;
  const weekly = nRange === 90;
  const bars = s.pts
    .map((p) => {
      const h = p.v != null ? Math.max(3, (p.v / top) * 100) : 0;
      const over = aim?.limit && p.v != null && p.v > aim.v;
      const text = `${weekly ? 'Week of ' : ''}${dayLabel(p.d, t)}, ${p.v != null ? `${fmt(Math.round(p.v))} ${unit}` : 'nothing logged'}`;
      const bar = `<span><i class="${over ? 'over' : ''}" style="height:${h.toFixed(1)}%"></i></span>`;
      // A day opens on Today when tapped. A week is only a summary.
      return weekly ? `<span class="ntb" role="img" aria-label="${esc(text)}">${bar}</span>` : `<button class="ntb" data-act="flday" data-k="${p.d}" aria-label="${esc(text)}. Open that day">${bar}</button>`;
    })
    .join('');
  const seg = (act: string, items: [string, string][], on: string, name: string) =>
    `<div class="seg" role="group" aria-label="${name}">${items.map(([k, l]) => `<button data-act="${act}" data-k="${k}" aria-pressed="${k === on}">${l}</button>`).join('')}</div>`;
  const first = s.pts[0].d,
    span = `${dayLabel(first, t)} to ${weekly ? 'today' : dayLabel(s.pts[s.pts.length - 1].d, t).toLowerCase()}`;
  return `<section class="card ntrend" aria-label="${label} over time">
  ${seg('nrange', [['7', '1 week'], ['30', '1 month'], ['90', '3 months']], String(nRange), 'Period')}
  <div class="nth"><small>Daily average, ${label.toLowerCase()}</small><b class="num">${s.avg != null ? fmt(s.avg) : '0'}<small> ${unit}</small></b><small class="num">${aim ? `${aim.limit ? 'Limit' : 'Target'} ${fmt(aim.v)} ${unit} · ` : ''}${s.logged} of ${s.total} days logged</small></div>
  <div class="ntbars${weekly ? ' wk13' : nRange === 30 ? ' d30' : ''}" style="--t:${aim ? ((aim.v / top) * 100).toFixed(1) : '0'}%${aim ? '' : ';--tl:none'}">${bars}</div>
  <small class="ntspan">${esc(span)}</small>
  ${seg('nkey', NKEYSETS[mode].map(([k, l]): [string, string] => [k, l]), key, 'Nutrient')}</section>`;
}
const nchips = (e: Pick<Entry, 'v'>) => `<span class="pcf num">${nutrientChips(e.v).map((c) => `<i class="${c.k}">${c.text}</i>`).join('')}</span>`;
sheetView('nutrition', () => {
  const d = viewDay(),
    isToday = d === today(),
    n = nutriMode === 'n',
    m = microRows(dayTotals(d), dayGaps(d));
  const es = [...(peekDay(d)?.e ?? [])].sort((a, b) => a.t - b.t);
  const top = n
    ? `<section class="card nsum" aria-label="Fibre, saturated fat, sodium and vitamins" style="margin-top:4px"><span class="trings four">${ringsHtml(d, 'nr')}</span></section>`
    : `<section class="card macros" aria-label="Macros" style="margin-top:4px;padding-bottom:6px">${macroRows(d)}</section>`;
  const food = `<div class="sec"><h2>${isToday ? 'Food today' : 'Food that day'}</h2><button class="link seclink" data-act="nutriadd">Add food</button></div>${
    es.length
      ? `<div class="res nfood">${es.map((e) => entryRow(e, n ? nchips(e) : pcf(e))).join('')}</div>`
      : emptyState('food', `Nothing logged ${isToday ? 'yet today' : 'on this day'}.`)
  }`;
  const micros = n && m ? `<div class="sec"><h2>Vitamins and minerals</h2><small>${m.onTarget} of ${m.counted} at target</small></div><div class="card"><div class="micros">${m.rows}</div></div><p class="note" style="margin:10px 2px 0">${m.note}</p>` : '';
  return { title: n ? 'Nutrients' : 'Macros', sub: `${esc(dayLabel(d))}${es.length ? ' · tap a food to change it' : ''}`, body: `${top}${trendCard(nutriMode)}${food}${micros}` };
});

// ---------- dashboard tiles ----------
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const chev = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const tileHead = (icon: string, bg: string, fg: string, title: string, right = '') => `<span class="th"><i class="ti" style="--qb:${bg};--qc:${fg}">${svg(icon)}</i><b>${title}</b>${right}</span>`;
const ICON = {
  macros: '<circle cx="12" cy="12" r="8"/><path d="M12 4v8l5.5 5.5"/>',
  nutrients: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-14 14Z"/><path d="m5 19 8-8"/>',
  weight: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3 3 0 0 1 6 0M12 10l1.5-1.5"/>',
  steps: '<circle cx="13" cy="4.5" r="1.8"/><path d="m10 21 2-6-3-3 1.5-4.5L14 9l3 2M8.5 12l-2 3"/>',
  water: '<path d="M12 3.5c3.4 4 5.8 7.2 5.8 10.2a5.8 5.8 0 0 1-11.6 0c0-3 2.4-6.2 5.8-10.2Z"/>',
};
const RING_COLOR = { fibre: 'var(--fib)', satfat: 'var(--amber)', sodium: 'var(--mute)', vitamins: 'var(--okc)' };

/** Macros and Nutrients, side by side; either opens the full Nutrition sheet. */
function nutritionTiles(d: string) {
  const T = S.targets,
    tot = dayTotals(d);
  const bar = (label: string, key: NKey, max: number, c: string) => {
    const x = val(tot, key),
      id = `t-${key}`;
    return `<span class="tm"><span><em>${label}</em><span class="num"><b${x > max ? ' class="ov"' : ''}>${Math.round(x)}</b> / ${max} g</span></span><i class="track"><i ${twAttr(id)} style="--c:${x > max ? 'var(--over)' : c};${tw(id, 'width', clamp((x / (max || 1)) * 100, 0, 100).toFixed(1) + '%', '0%')}"></i></i></span>`;
  };
  const rings = ringsHtml(d, 'tr');
  return `<div class="tiles">
  <button class="card tile" data-act="nutri" data-k="m" aria-label="Macros. Open the food behind them">${tileHead(ICON.macros, 'light-dark(#EEF2FD,#1F2742)', 'var(--pro)', 'Macros', chev)}
   ${bar('Protein', 'protein', T.protein, 'var(--pro)')}${bar('Carbs', 'carbs', T.carbs, 'var(--carb)')}${bar('Fat', 'fat', T.fat, 'var(--fat)')}</button>
  <button class="card tile" data-act="nutri" data-k="n" aria-label="Nutrients. Open the food behind them">${tileHead(ICON.nutrients, 'light-dark(#E7F5F1,#12302A)', 'var(--okc)', 'Nutrients', chev)}
   <span class="trings">${rings}</span></button></div>`;
}

/** Fibre, saturated fat, sodium and the vitamin count for a day as four small rings. */
function ringsHtml(d: string, pre: string) {
  return nutrientRings(dayTotals(d), dayGaps(d))
    .map((r) => {
      const id = `${pre}-${r.key}`;
      const label = `${r.label}${r.unit ? ' ' + r.unit : ''}`;
      return `<span class="tring"><span class="r"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="tr" cx="18" cy="18" r="15"/><circle class="fg" cx="18" cy="18" r="15" ${twAttr(id)} style="--c:${r.over ? 'var(--over)' : RING_COLOR[r.key]};${tw(id, 'stroke-dashoffset', (94.25 * (1 - r.frac)).toFixed(2), '94.25')}"/></svg><b class="num">${r.text}</b></span>${label}</span>`;
    })
    .join('');
}

/** Weight, steps and water for the day being looked at. */
function habitTiles(d: string, t: string) {
  const pr = S.profile!,
    L = peekDay(d);
  const es = wEntries(S.weights).filter((e) => e[0] <= d),
    last = latestWeight(d),
    avg = last ? avg7(es, last.date) : null;
  const pct = avg ? clamp(((pr.startKg - avg) / (pr.startKg - pr.goalKg || 1)) * 100, 0, 100) : 0;
  const spark = sparkPath(es.slice(-14).map((e) => e[1]), 100, 28);
  const when = !last ? '' : last.date === d ? (d === t ? 'This morning' : 'That morning') : `Last weighed ${dayLabel(last.date, t).replace(/^Yesterday$/, 'yesterday')}`;
  const toGo = avg != null ? Math.max(0, avg - pr.goalKg) : null;
  const gd = goalDate(es, pr.goalKg);
  const weight = `<div class="card tile">${tileHead(ICON.weight, 'light-dark(#F3ECFB,#2A2140)', 'light-dark(#7A4BC2,#B79BEA)', 'Weight', `<button class="tplus" data-act="wopen" aria-label="Log weight">${plusSvg}</button>`)}
   <b class="tbig num">${last ? last.kg.toFixed(1) : pr.startKg.toFixed(1)}<small> kg</small></b>
   <small>${last ? `${when}. ${toGo ? `${toGo.toFixed(1)} kg to ${pr.goalKg}` : `At your ${pr.goalKg} kg goal`}` : `Start weight. Goal ${pr.goalKg} kg`}</small>${gd.kind === 'date' ? `<small class="tgoal">On pace for ${nice(gd.date, gd.date.slice(0, 4) !== t.slice(0, 4))}</small>` : ''}
   ${spark ? `<svg class="tspark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="${spark}"/></svg>` : ''}
   <div class="prog" role="img" aria-label="${Math.round(pct)}% of the way to your goal"><i ${twAttr('goal')} style="${tw('goal', 'width', pct.toFixed(1) + '%', '0%')}"></i></div></div>`;
  const goal = stepGoal(S.prefs),
    count = stepsOf(L),
    done = stepsDone(L, goal),
    week = stepWeek(d, S.days, goal),
    n = week.filter((x) => x.done).length;
  // A day ticked before counts existed has no number: it shows as the goal reached.
  const big = fmt(stepsShown(L, goal));
  const frac = count != null ? clamp(count / goal, 0, 1) : done ? 1 : 0;
  const steps = `<button class="card tile" data-act="stopen" aria-label="Steps. ${count != null ? `${fmt(count)} of ${fmt(goal)}` : done ? 'Goal reached' : 'None logged'}. Open to add or change">${tileHead(ICON.steps, 'light-dark(#E9F5EC,#16301F)', 'var(--fib)', 'Steps', chev)}
   <b class="tbig num">${big}</b>
   <small class="num${done ? ' stdone' : ''}">${done ? 'Goal reached' : `of ${fmt(goal)}`}</small>
   <span class="prog st" aria-hidden="true"><i ${twAttr('stp')} style="${tw('stp', 'width', (frac * 100).toFixed(1) + '%', '0%')}"></i></span>
   <span class="tdots" aria-hidden="true">${week.map((x) => `<i class="${x.done ? 'on' : ''}"></i>`).join('')}</span>
   <small>${n} of the last 7 days</small></button>`;
  // Water: a glass in one tap, without opening anything; the sheet has any amount, the week and the goal.
  setWaterDay(d);
  const wg = waterGoal(S.prefs),
    wml = waterOf(L),
    wdone = wml >= wg;
  const water = `<div class="card tile wtile"><button class="wth" data-act="h2oopen" aria-label="Water. ${mlText(wml)} of ${mlText(wg)}. Open for another amount, the week and your goal">${tileHead(ICON.water, 'light-dark(#E6F0FB,#14263A)', 'var(--water)', 'Water', chev)}</button>
   <span class="wnow"><b class="tbig num">${mlText(wml)}</b><small class="num${wdone ? ' stdone' : ''}">${wdone ? 'Goal reached' : `of ${mlText(wg)}`}</small></span>
   <span class="prog wt" aria-hidden="true"><i ${twAttr('wtr')} style="${tw('wtr', 'width', (clamp(wml / wg, 0, 1) * 100).toFixed(1) + '%', '0%')}"></i></span>
   <span class="wbtns"><button class="ghost" data-act="h2osub"${wml ? '' : ' disabled'} aria-label="Take away a glass, ${GLASS} ml">−</button><button class="btn" data-act="h2oadd" data-k="${GLASS}">+ Glass<small>${GLASS} ml</small></button><button class="ghost" data-act="h2oadd" data-k="500">+ Bottle<small>500 ml</small></button></span></div>`;
  return `<div class="tiles">${weight}${steps}${water}</div>`;
}

function mealRow(d: string, slot: Slot, i: number) {
  const L = peekDay(d);
  const es = (L?.e ?? []).filter((e) => e.slot === slot);
  const name = SLOT_NAME[slot];
  const y = peekDay(addDays(d, -1))?.e.filter((e) => e.slot === slot) ?? [];
  const copy = !es.length && y.length ? `<button class="link" data-act="sameyday" data-k="${slot}">Same as ${d === today() ? 'yesterday' : 'the day before'} (${fmt(val(totals(y), 'kcal'))} kcal)</button>` : '';
  const status = (txt: string, on = false) => `<span class="ms">${name}<i aria-hidden="true"></i><b class="${on ? 'on' : ''}">${txt}</b></span>`;
  // The words open the log sheet too, not only the small plus beside them.
  const logText = `<button class="mt2 mtb" data-act="logslot" data-k="${slot}">${status('Nothing yet')}<span class="nm">Log ${name.toLowerCase()}</span></button>`;
  if (es.length) {
    const tot = totals(es);
    const first = es[0];
    const title = es.length === 1 ? esc(first.name) : `${esc(first.name)} and ${es.length - 1} more`;
    const textInner = `${status(es.length === 1 ? `Logged ${clock12(first.t)}` : 'Logged', true)}<span class="nm">${title}</span><span class="kk num">${fmt(val(tot, 'kcal'))} kcal · ${Math.round(val(tot, 'protein'))} g protein</span>`;
    const text = es.length === 1 ? `<button class="mt2" data-act="entry" data-k="${first.id}" style="border:0;background:none;padding:0;text-align:left" aria-label="Edit ${esc(first.name)}">${textInner}</button>` : `<div class="mt2">${textInner}</div>`;
    const ents = es.length > 1 ? `<div class="ents">${es.map(entryBtn).join('')}</div>` : '';
    return `<li><div class="mr">${plate(slot, true)}${text}<span class="tick on" role="img" aria-label="${name} logged">${tick()}</span></div>${ents}
    <div class="macts">${es.length === 1 ? `<button class="ghost sm" data-act="entry" data-k="${first.id}">Edit</button>` : ''}<button class="ghost sm" data-act="logslot" data-k="${slot}">${plus}Add food</button>${es.length > 1 ? `<button class="ghost sm" data-act="mealmove" data-k="${slot}" aria-label="Change the time, day or meal of this ${name.toLowerCase()}">Time and day</button><button class="ghost sm" data-act="mealsave" data-k="${slot}">Save as meal</button>` : ''}</div></li>`;
  }
  if (S.prefs.plan && !L?.hide?.[slot]) {
    const m = planMeal(d, i);
    // Logging your own food leads. The plan meal is a suggestion that takes one tap to accept.
    return `<li><div class="mr">${plate(slot, false)}${logText}
    <button class="tick" data-act="logslot" data-k="${slot}" aria-label="Log ${name.toLowerCase()}">${plus}</button></div>
    <div class="sug"><span class="sugt"><small>From your plan</small><b>${esc(m.name)}</b><small class="num">${fmt(val(m.v, 'kcal'))} kcal · ${Math.round(val(m.v, 'protein'))} g protein</small></span>
    <span class="suga"><button class="ghost sm" data-act="plate" data-k="${slot}" aria-label="Log the plan ${name.toLowerCase()}, ${esc(m.name)}">Log it</button><button class="ghost sm" data-act="plswap" data-k="${slot}">Swap</button><button class="ghost sm" data-act="plhide" data-k="${slot}" aria-label="Hide the plan ${name.toLowerCase()} for this day">Hide</button></span></div>${copy ? `<div class="macts">${copy}</div>` : ''}</li>`;
  }
  return `<li><div class="mr">${plate(slot, false)}${logText}
  <button class="tick" data-act="logslot" data-k="${slot}" aria-label="Log ${name.toLowerCase()}">${plus}</button></div>${copy ? `<div class="macts">${copy}</div>` : ''}</li>`;
}
const entryBtn = (e: Entry) =>
  `<button class="entry" data-act="entry" data-k="${e.id}"><span><b>${esc(e.name)}</b><br><small>${clock12(e.t)} · ${e.g ? fmt(e.g) + ' g · ' : ''}${Math.round(val(e.v, 'protein'))} g protein</small></span><span class="num">${fmt(val(e.v, 'kcal'))}</span></button>`;

function nudgeHtml(d: string, p: number) {
  const pend = pendingPlan(d);
  if (!pend.length || pend.length > 2) return '';
  const add = pend.reduce((a, s) => a + val(planMeal(d, SLOTS.indexOf(s)).v, 'protein'), 0);
  const T = S.targets.protein;
  const names = pend.map((s) => SLOT_NAME[s]);
  const who = names.length === 2 ? `${names[0]} and ${names[1].toLowerCase()}` : names[0];
  const reach = p < T && p + add >= T ? `, enough to reach ${T} g today` : '';
  return `<div class="card nudge"><span>${who} from your plan add${names.length === 1 ? 's' : ''} ${Math.round(add)} g protein${reach}.</span><button class="btn" data-act="logrest">${names.length === 2 ? 'Log both' : 'Log it'}</button></div>`;
}

function vToday() {
  const t = today(),
    d = viewDay(),
    isToday = d === t,
    dow = planDayFor(d),
    tot = dayTotals(d);
  const p = val(tot, 'protein'),
    k = val(tot, 'kcal');
  const act0 = S.active ? S.lifts[S.active] : null;
  const gym = S.prefs.gymDays.includes(dow),
    nd = nextDay(),
    nds = programme().s[nd];
  const thisWeek = trainedDays(t).size;
  const train = act0
    ? `<h3>${esc(sessionName(act0))} in progress</h3><p class="note">Started ${new Date(act0.t0).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' })}</p><a class="btn" href="#train">Continue workout</a>`
    : gym
      ? `<h3>Gym day: ${esc(nds.n)}</h3><p class="note">${esc(nds.t)}, ${nds.x.length} exercises, about an hour plus a 10 to 15 minute incline walk.</p><button class="btn" data-act="start" data-k="${esc(nd)}">Start ${esc(nds.n)}</button>`
      : `<h3>Rest day</h3><p class="note">Walk your ${fmt(stepGoal(S.prefs))} steps. Next session is ${esc(nds.n)}.</p><button class="ghost" data-act="start" data-k="${esc(nd)}">Train anyway</button>`;
  return `<section class="wrap">${weekHtml(d)}
  ${heroHtml(k, p, isToday)}
  ${nutritionTiles(d)}
  <div class="sec"><h2>Meals</h2><button class="link seclink" data-act="foodlog">Food log</button></div>
  <ul class="card mlist" aria-label="Meals on ${isToday ? 'today' : esc(dayLabel(d, t))}">${SLOTS.map((s, i) => mealRow(d, s, i)).join('')}</ul>
  ${isToday ? nudgeHtml(d, p) : ''}
  <div class="sec"><h2>${isToday ? 'Body and habits' : 'That day'}</h2><small>${isToday ? `${thisWeek} of ${S.prefs.gymDays.length} sessions this week` : esc(dayLabel(d, t))}</small></div>
  ${habitTiles(d, t)}
  ${isToday ? `<div class="card" style="margin-top:10px">${train}</div>` : ''}
  ${isToday && dow === 6 && S.prefs.plan ? prepCard(d) : ''}</section>`;
}

export function prepCard(d: string) {
  const ws = weekStart(d),
    t = S.prep[ws] ?? {};
  const items = prepFor(dietOf(S.profile ?? {}), S.prefs.currency);
  return `<div class="card" style="margin-top:12px"><h3>Sunday 45 minute prep</h3><ul class="list" style="margin-top:8px">${items.map((p, i) => `<li class="check ${t[i] ? 'done' : ''}"><button class="chk" data-act="prep" data-k="${i}" aria-pressed="${!!t[i]}" aria-label="Done">${tickSvg}</button><span>${esc(p)}</span></li>`).join('')}</ul></div>`;
}

/** Slot to suggest when "Add food" is tapped without one: by time of day. */
export function slotNow(): Slot {
  const h = new Date().getHours();
  return h < 11 ? 'b' : h < 15 ? 'l' : h < 18 ? 's' : 'd';
}

const backSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
function headToday() {
  const t = today(),
    d = viewDay(),
    dt = parseDate(d);
  const sub = `${DAYN[planDayFor(d)]}, ${dt.getDate()} ${MON_LONG[dt.getMonth()]}`;
  if (d !== t) {
    const ago = daysBetween(d, t);
    const title = ago === 1 ? 'Yesterday' : ago <= 30 ? `${ago} days ago` : nice(d, true);
    return { sub, title, extra: `<button class="pill glass back" data-act="daytoday">${backSvg}Today</button>` };
  }
  // Days logged in the last 7, not a streak: one missed day costs one day, so nobody starts again from zero.
  const n = S.profile ? weekLogged(d) : 0;
  const pill =
    n >= 2
      ? `<button class="pill glass wkpill" data-act="wkinfo" data-k="${n}" aria-label="${n} of the last 7 days logged"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span class="num" aria-hidden="true">${n}/7</span></button>`
      : '';
  return { sub, title: greeting(), extra: pill };
}
const MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

view('today', vToday, undefined, headToday);

function logPlan(slot: Slot) {
  const d = viewDay(),
    day = planDayFor(d);
  logPlanMeal(d, slot, day, SLOTS.indexOf(slot), planFactor(day));
}

act({
  plate(k) {
    const slot = k as Slot,
      d = viewDay();
    logged(d, () => logPlan(slot), `${SLOT_NAME[slot]} logged`);
    save();
    render(true);
  },
  logrest() {
    const d = viewDay(),
      pend = pendingPlan(d);
    if (!pend.length) return;
    logged(d, () => pend.forEach(logPlan), pend.length === 1 ? `${SLOT_NAME[pend[0]]} logged` : 'Both logged');
    save();
    render(true);
  },
  wkday(k) {
    haptic('tap');
    showDay(k);
    render(true);
  },
  wkinfo(k) {
    haptic('tap');
    toast(+k === 7 ? 'Logged every day this week' : `Logged ${k} of the last 7 days. A missed day only costs that day.`);
  },
  daytoday() {
    haptic('tap');
    showDay(null);
    render(true);
    window.scrollTo(0, 0);
  },
  foodlog() {
    haptic('tap');
    openSheet('foodlog');
  },
  nutri(k) {
    haptic('tap');
    nutriMode = k === 'n' ? 'n' : 'm';
    openSheet('nutrition');
  },
  nutriadd: () => openLog(slotNow(), viewDay()),
  nrange(k) {
    nRange = k === '30' ? 30 : k === '90' ? 90 : 7;
    renderSheet();
  },
  nkey(k) {
    if (NKEYSETS[nutriMode].some((x) => x[0] === k)) nKey[nutriMode] = k as NKey;
    renderSheet();
  },
  wopen: () => openWeight(viewDay()),
  plswap: (k) => openSwap(k as Slot, viewDay()),
  plhide(k) {
    (dayLog(viewDay()).hide ??= {})[k as Slot] = 1;
    haptic('tap');
    save();
    render(true);
  },
  logslot: (k) => openLog((k as Slot) || slotNow(), viewDay()),
  entry: (k) => openEntry(k),
  mealsave: (k) => openSaveMeal(viewDay(), k as Slot),
  mealmove: (k) => openMealMove(viewDay(), k as Slot),
  sameyday(k) {
    const d = viewDay(),
      n = copyEntries(addDays(d, -1), d, k as Slot);
    if (!n) return;
    haptic('press');
    save();
    render(true);
    toast(`Copied ${n} food${n === 1 ? '' : 's'} from ${d === today() ? 'yesterday' : 'the day before'}`);
  },
  stopen: () => openSteps(viewDay()),
  prep(k) {
    const ws = weekStart(today());
    const t = (S.prep[ws] ??= {});
    if (t[+k]) delete t[+k];
    else t[+k] = 1;
    for (const w of Object.keys(S.prep)) if (w < addDays(ws, -28)) delete S.prep[w];
    haptic('tap');
    save();
    render(true);
  },
  goTrain: () => go('train'),
});
