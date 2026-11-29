import type { Est } from './estimate';
import { dayLog, findEntry, peekDay, scaledPlanDay } from './logic';
import { I, val, type NKey, type NVec } from './nutrients';
import type { Entry, Slot } from './state';
import { PLAN_FOODS, mealGaps, mealNutrients, roundItemGrams } from './data/plan';
import { addDays, iso, pad, parseDate, sum } from './util';

// Editing a food after it was logged. The sheet works on a Draft, a copy of the entry, and nothing in the
// save changes until applyDraft(). No page needed, so all of it is tested.

export type PlanItem = [number | string, number];

export interface Draft {
  id: string;
  /** The day the entry is filed under now. */
  from: string;
  date: string;
  /** Clock time as HH:MM. */
  time: string;
  slot: Slot;
  name: string;
  g: number | null;
  /** How far a food with no grams (a quick add) has been scaled since the sheet opened. */
  serv: number;
  v: NVec;
  x?: NKey[];
  /** Nutrients estimated from a similar database food; one typed over is the person's own. */
  est?: Est;
  /** The items of a plan meal; the nutrients are always their sum. */
  items?: PlanItem[];
}

/** How far back a food can be moved: older logs are pruned (see prune() in logic.ts). */
export const EDIT_DAYS_BACK = 366;

export const clockOf = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** The timestamp for a date (YYYY-MM-DD) and a clock time (HH:MM), in the phone's time zone. NaN if either is malformed. */
export function stampOf(date: string, time: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!validDate(date) || !m || +m[1] > 23 || +m[2] > 59) return NaN;
  const d = parseDate(date);
  d.setHours(+m[1], +m[2], 0, 0);
  return d.getTime();
}
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseDate(s)) === s;

const r4 = (x: number) => (x === 0 ? 0 : Number(x.toPrecision(4)));
const scaled = (v: NVec, f: number): NVec => v.map((x) => (x == null ? null : r4(x * f)));
const copyItems = (items: readonly PlanItem[]): PlanItem[] => items.map(([id, g]): PlanItem => [id, g]);

/**
 * What a logged plan meal was made of. Meals logged before items were kept get them worked back out
 * from the plan, but only while the plan still gives the same grams and calories for that meal.
 */
export function itemsOf(e: Entry): PlanItem[] | undefined {
  if (e.items?.length) return e.items.every(([id]) => PLAN_FOODS[String(id)]) ? copyItems(e.items) : undefined;
  if (!e.plan || !e.g) return undefined;
  const [day, idx] = e.plan.split('-').map(Number);
  const m = Number.isInteger(day) && Number.isInteger(idx) ? scaledPlanDay(day)?.[idx] : undefined;
  if (!m?.items.length || !m.items.every(([id]) => PLAN_FOODS[String(id)])) return undefined;
  if (sum(m.items, (x) => x[1]) !== e.g || Math.abs(val(m.v, 'kcal') - val(e.v, 'kcal')) > 1) return undefined;
  return copyItems(m.items);
}

export function draftOf(date: string, e: Entry): Draft {
  const d: Draft = { id: e.id, from: date, date, time: clockOf(e.t), slot: e.slot, name: e.name, g: e.g, serv: 1, v: [...e.v] };
  if (e.x?.length) d.x = [...e.x];
  if (e.est) d.est = { from: e.est.from, k: [...e.est.k] };
  const items = itemsOf(e);
  if (items) d.items = items;
  return d;
}

function recount(d: Draft) {
  if (!d.items) return;
  d.v = mealNutrients(d.items);
  d.g = sum(d.items, (x) => x[1]);
  const x = mealGaps(d.items);
  if (x.length) d.x = x;
  else delete d.x;
}

/** Scale the whole food: plan items go to practical portions (whole rotis, nearest 10 g), anything else scales exactly. */
export function scaleDraft(d: Draft, f: number) {
  if (!(f > 0) || !Number.isFinite(f)) return;
  if (d.items) {
    d.items = d.items.map(([id, g]): PlanItem => [id, roundItemGrams(id, g * f)]);
    return recount(d);
  }
  d.v = scaled(d.v, f);
  if (d.g) d.g = Math.round(d.g * f * 10) / 10;
  else d.serv = Math.round(d.serv * f * 100) / 100;
}

/** Change how many grams were eaten; nutrients follow. Ignored for foods logged without grams. */
export function setGrams(d: Draft, grams: number) {
  if (!d.g || !(grams > 0) || !Number.isFinite(grams)) return;
  scaleDraft(d, grams / d.g);
  if (!d.items) d.g = Math.round(grams * 10) / 10;
}

/** Change one item of a plan meal. Zero grams takes the item out, except the last one. */
export function setItem(d: Draft, i: number, grams: number) {
  if (!d.items?.[i]) return;
  if (!(grams > 0)) {
    if (d.items.length < 2) return;
    d.items.splice(i, 1);
  } else d.items[i] = [d.items[i][0], Math.round(grams)];
  recount(d);
}

/** Type over one nutrient (calories, protein and so on). */
export function setValue(d: Draft, key: NKey, n: number) {
  if (!Number.isFinite(n)) return;
  d.v[I[key]] = Math.max(0, n);
  if (d.est) {
    d.est.k = d.est.k.filter((k) => k !== key);
    if (!d.est.k.length) delete d.est;
  }
}

/** Save the draft into the food log. Returns what is wrong, or null when it is saved. */
export function applyDraft(d: Draft, todayIso: string): string | null {
  if (!validDate(d.date)) return 'Pick a valid date';
  if (d.date > todayIso) return "You can't log food for a future day";
  if (d.date < addDays(todayIso, -EDIT_DAYS_BACK)) return 'Pick a day in the last year';
  const hit = findEntry(d.id);
  if (!hit) return 'This food no longer exists';
  const e = hit.e;
  const t = stampOf(d.date, d.time);
  e.name = d.name.trim().slice(0, 80) || e.name;
  e.slot = d.slot;
  e.g = d.g;
  e.v = [...d.v];
  if (d.x?.length) e.x = [...d.x];
  else delete e.x;
  if (d.est?.k.length) e.est = { from: d.est.from, k: [...d.est.k] };
  else delete e.est;
  if (d.items) e.items = copyItems(d.items);
  e.t = Number.isNaN(t) ? stampOf(d.date, clockOf(e.t)) : t;
  if (hit.date !== d.date) {
    const old = dayLog(hit.date).e;
    old.splice(old.indexOf(e), 1);
    dayLog(d.date).e.push(e);
  }
  dayLog(d.date).e.sort((a, b) => a.t - b.t);
  return null;
}

/**
 * Moves every food of one meal on one day to another meal, another day or another time in one go. Each food
 * goes through a draft, so the same rules apply as when one food is changed. With a time, every food takes it
 * and they keep their order; without one, each keeps its own clock time. Returns how many foods moved, or a
 * message when nothing could be moved.
 */
export function moveMeal(from: { date: string; slot: Slot }, to: { date: string; slot: Slot; time?: string }, todayIso: string): number | string {
  const es = (peekDay(from.date)?.e ?? []).filter((e) => e.slot === from.slot).sort((a, b) => a.t - b.t);
  if (!es.length) return 'There is nothing in that meal to move';
  for (const e of es) {
    const d = draftOf(from.date, e);
    d.date = to.date;
    d.slot = to.slot;
    if (to.time) d.time = to.time;
    // The day is the only thing that can be refused, and it is the same for every food: the first one decides.
    const err = applyDraft(d, todayIso);
    if (err) return err;
  }
  // Foods given the same time would lose their order when sorted, so each sits a millisecond after the last.
  const base = to.time ? stampOf(to.date, to.time) : NaN;
  if (!Number.isNaN(base)) {
    es.forEach((e, i) => (e.t = base + i));
    dayLog(to.date).e.sort((a, b) => a.t - b.t);
  }
  return es.length;
}
