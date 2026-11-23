import { S } from './app';
import { forGrams, type Food } from './foods';
import { add, zero, type NVec } from './nutrients';
import type { DayLog, Entry, Session, Slot } from './state';
import { addDays, parseDate, sum, uid } from './util';
import { PLAN, type PlanMeal } from './data/plan';
import { ORDER } from './data/workouts';

// ---------- food log ----------
export const dayLog = (d: string): DayLog => (S.days[d] ??= { e: [] });
export const peekDay = (d: string): DayLog | undefined => S.days[d];

export function totals(entries: Entry[]): NVec {
  return entries.reduce((acc, e) => add(acc, e.v), zero());
}
export const dayTotals = (d: string) => totals(S.days[d]?.e ?? []);

export function logFood(date: string, slot: Slot, f: Food, grams: number): Entry {
  const e: Entry = { id: uid(), slot, name: f.brand ? `${f.name} (${f.brand})` : f.name, fid: f.id, g: grams, v: forGrams(f, grams), t: Date.now() };
  dayLog(date).e.push(e);
  rememberFood(f);
  return e;
}

export function logPlanMeal(date: string, slot: Slot, day: number, idx: number, factor = 1): Entry {
  const m = PLAN[day][idx];
  const grams = sum(m.items, (x) => x[1]);
  const e: Entry = { id: uid(), slot, name: m.name, fid: null, g: Math.round(grams * factor), v: m.v.map((x) => (x == null ? null : x * factor)), plan: `${day}-${idx}`, t: Date.now() };
  dayLog(date).e.push(e);
  return e;
}

export function logQuick(date: string, slot: Slot, name: string, kcal: number, protein: number, carbs: number, fat: number): Entry {
  const v = zero().map(() => null) as NVec;
  v[0] = kcal;
  v[1] = protein;
  v[2] = carbs;
  v[3] = fat;
  const e: Entry = { id: uid(), slot, name: name || 'Quick add', fid: null, g: null, v, t: Date.now() };
  dayLog(date).e.push(e);
  return e;
}

/** Change how much of a logged item was eaten; nutrients scale linearly. */
export function resizeEntry(e: Entry, grams: number) {
  if (!e.g || grams <= 0) return;
  const f = grams / e.g;
  e.v = e.v.map((x) => (x == null ? null : x * f));
  e.g = Math.round(grams);
}

export function findEntry(id: string): { date: string; e: Entry } | null {
  for (const [date, d] of Object.entries(S.days)) {
    const e = d.e.find((x) => x.id === id);
    if (e) return { date, e };
  }
  return null;
}
export function removeEntry(id: string) {
  for (const d of Object.values(S.days)) {
    const i = d.e.findIndex((x) => x.id === id);
    if (i >= 0) d.e.splice(i, 1);
  }
}

export function rememberFood(f: Food) {
  const snap: Food = { id: f.id, name: f.name, src: f.src, v: f.v, portions: f.portions.slice(0, 4), brand: f.brand };
  S.recent = [snap, ...S.recent.filter((x) => x.id !== f.id)].slice(0, 30);
}

export const planDayFor = (date: string) => (parseDate(date).getDay() + 6) % 7;
export const planMeal = (date: string, slotIdx: number): PlanMeal => PLAN[planDayFor(date)][slotIdx];

/** Drop food logs older than ~13 months to keep storage small (weights and workouts are kept). */
export function prune(todayIso: string) {
  const cut = addDays(todayIso, -400);
  for (const k of Object.keys(S.days)) if (k < cut) delete S.days[k];
}

export { wEntries, avg7, weeklyRate, stalled, type WEntry } from './trend';

// ---------- training ----------
export const sessions = (): Session[] =>
  Object.values(S.lifts).sort((a, b) => (b.date + (b.t0 || 0)).localeCompare(a.date + (a.t0 || 0)));

export function lastSets(k: string, exclude?: string) {
  for (const s of sessions()) {
    if (s.id === exclude || !s.ex[k]) continue;
    const d = s.ex[k].filter((x) => x.ok);
    if (d.length) return d;
  }
  return null;
}
export function nextDay() {
  const done = sessions().find((s) => s.done);
  return done ? ORDER[(ORDER.indexOf(done.day) + 1) % ORDER.length] : ORDER[0];
}
