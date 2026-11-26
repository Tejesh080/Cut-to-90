import { S } from './app';
import { forGrams, type Food } from './foods';
import { add, dietOf, nutrientGaps, zero, type NKey, type NVec } from './nutrients';
import type { DayLog, Entry, Session, Slot, State } from './state';
import { addDays, dowOf, iso, parseDate, sum, uid, weekStart } from './util';
import { PLAN_FOODS, planFactorFor, planFor, scalePlanDay, scalePlanMeal, type PlanMeal } from './data/plan';
import { ORDER, PROG } from './data/workouts';
import { cleanName } from './session';
import { noteUse } from './usage';

// ---------- food log ----------
export const dayLog = (d: string): DayLog => (S.days[d] ??= { e: [] });
export const peekDay = (d: string): DayLog | undefined => S.days[d];

export function totals(entries: Entry[]): NVec {
  return entries.reduce((acc, e) => add(acc, e.v), zero());
}
export const dayTotals = (d: string) => totals(S.days[d]?.e ?? []);
/** Nutrients whose day total is only a lower bound because some logged foods have no data for them. */
export const dayGaps = (d: string): Set<NKey> => nutrientGaps(S.days[d]?.e ?? []);

/** A usual clock time for each meal, used when food is logged for a day other than today. */
const SLOT_TIME: Record<Slot, [number, number]> = { b: [8, 0], l: [13, 0], s: [17, 0], d: [20, 0] };
/** When a newly logged food was eaten: now if it is for today, otherwise a usual time for that meal on its day. */
export function logTime(date: string, slot: Slot, now = Date.now()): number {
  if (date === iso(new Date(now))) return now;
  const d = parseDate(date);
  d.setHours(SLOT_TIME[slot][0], SLOT_TIME[slot][1], 0, 0);
  return d.getTime();
}

/** Logs `grams` of a food. `name` replaces the food's own name on the entry, as the AI check screen shows it. */
export function logFood(date: string, slot: Slot, f: Food, grams: number, name?: string): Entry {
  const e: Entry = { id: uid(), slot, name: name?.trim() || (f.brand ? `${f.name} (${f.brand})` : f.name), fid: f.id, g: grams, v: forGrams(f, grams), t: logTime(date, slot) };
  if (f.x?.length) e.x = [...f.x];
  dayLog(date).e.push(e);
  rememberFood(f);
  noteUse(S.used, f.id, grams);
  return e;
}

/** The active 7-day meal plan for the user's diet and currency (AUD saves keep the legacy Adelaide plan). */
export function activePlan(s: Pick<State, 'profile' | 'prefs'> = S): PlanMeal[][] {
  return planFor(dietOf(s.profile ?? {}), s.prefs.currency);
}

/** Portion scaling factor for a plan day against the user's calorie target (always 1 for legacy AUD saves). */
export function planFactor(day: number, s: Pick<State, 'profile' | 'prefs' | 'targets'> = S): number {
  return planFactorFor(activePlan(s)[day], s.targets.kcal, s.prefs.currency);
}

/** Scaled, practically rounded and calorie-balanced meals for a single plan day. */
export function scaledPlanDay(day: number, s: Pick<State, 'profile' | 'prefs' | 'targets'> = S): PlanMeal[] {
  return scalePlanDay(activePlan(s)[day], s.targets.kcal, s.prefs.currency);
}

export function logPlanMeal(date: string, slot: Slot, day: number, idx: number, factor?: number): Entry {
  const m =
    factor === undefined || Math.abs(factor - planFactor(day)) < 1e-6
      ? scaledPlanDay(day)[idx]
      : scalePlanMeal(activePlan()[day][idx], factor);
  const grams = sum(m.items, (x) => x[1]);
  const e: Entry = { id: uid(), slot, name: m.name, fid: null, g: grams, v: m.v, plan: `${day}-${idx}`, t: logTime(date, slot) };
  if (m.x?.length) e.x = [...m.x];
  if (m.items.length && m.items.every(([id]) => PLAN_FOODS[String(id)])) e.items = m.items.map(([id, g]): [number | string, number] => [id, g]);
  dayLog(date).e.push(e);
  return e;
}

export function logQuick(date: string, slot: Slot, name: string, kcal: number, protein: number, carbs: number, fat: number): Entry {
  const v = zero().map(() => null) as NVec;
  v[0] = kcal;
  v[1] = protein;
  v[2] = carbs;
  v[3] = fat;
  const e: Entry = { id: uid(), slot, name: name || 'Quick add', fid: null, g: null, v, t: logTime(date, slot) };
  dayLog(date).e.push(e);
  return e;
}

/**
 * Copies the food of one day (or one meal of it) to another day as new entries, at the same time of day.
 * Copying into today never stamps a time that has not happened yet. Returns how many were copied.
 */
export function copyEntries(from: string, to: string, slot?: Slot, now = Date.now()): number {
  const src = (S.days[from]?.e ?? []).filter((e) => !slot || e.slot === slot);
  if (!src.length || from === to) return 0;
  const day = parseDate(to);
  for (const e of src) {
    const was = new Date(e.t);
    const at = new Date(day);
    at.setHours(was.getHours(), was.getMinutes(), 0, 0);
    const copy: Entry = { ...e, v: [...e.v], id: uid(), t: Math.min(at.getTime(), now) };
    if (e.x) copy.x = [...e.x];
    if (e.items) copy.items = e.items.map(([id, g]): [number | string, number] => [id, g]);
    dayLog(to).e.push(copy);
    if (e.fid != null && e.g) noteUse(S.used, e.fid, e.g, now);
  }
  dayLog(to).e.sort((a, b) => a.t - b.t);
  return src.length;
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
  if (f.diet) snap.diet = f.diet;
  if (f.jain) snap.jain = true;
  if (f.x?.length) snap.x = [...f.x];
  S.recent = [snap, ...S.recent.filter((x) => x.id !== f.id)].slice(0, 30);
}

/** Replaces a food of the user's own after an edit, keeping its place in your foods and recent foods. */
export function updateOwnFood(f: Food) {
  const i = S.myFoods.findIndex((m) => m.id === f.id);
  if (i < 0) return false;
  S.myFoods[i] = f;
  const r = S.recent.findIndex((m) => m.id === f.id);
  if (r >= 0) {
    rememberFood(f);
    const [snap] = S.recent.splice(0, 1);
    S.recent.splice(r, 0, snap);
  }
  return true;
}

/** Removes a food of the user's own (a label food, barcode product or recipe). Entries already logged keep their values. */
export function forgetFood(id: Food['id']) {
  const n = S.myFoods.length;
  S.myFoods = S.myFoods.filter((f) => f.id !== id);
  S.recent = S.recent.filter((f) => f.id !== id);
  return S.myFoods.length < n;
}

export const planDayFor = (date: string) => (parseDate(date).getDay() + 6) % 7;
export const planMeal = (date: string, slotIdx: number, s: Pick<State, 'profile' | 'prefs' | 'targets'> = S): PlanMeal => {
  return scaledPlanDay(planDayFor(date), s)[slotIdx];
};

/** Days in a row with something logged, counting back from today (or from yesterday if today is still empty). */
export function streak(todayIso: string, days: Record<string, DayLog> = S.days): number {
  let d = days[todayIso]?.e.length ? todayIso : addDays(todayIso, -1);
  let n = 0;
  while (days[d]?.e.length && n < 3650) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Drop food logs older than ~13 months to keep storage small (weights and workouts are kept). */
export function prune(todayIso: string) {
  const cut = addDays(todayIso, -400);
  for (const k of Object.keys(S.days)) if (k < cut) delete S.days[k];
}

export { wEntries, avg7, weeklyRate, stalled, type WEntry } from './trend';

// ---------- training ----------
export const sessions = (): Session[] =>
  Object.values(S.lifts).sort((a, b) => (b.date + (b.t0 || 0)).localeCompare(a.date + (a.t0 || 0)));

/**
 * The days of this week (0 is Monday) with at least one finished session, up to the week of the given day.
 * A day counts once however many sessions it has, so Today and Train always show the same number.
 */
export function trainedDays(d: string): Set<number> {
  const ws = weekStart(d);
  return new Set(
    sessions()
      .filter((s) => s.done && s.date >= ws && s.date <= addDays(ws, 6))
      .map((s) => dowOf(s.date)),
  );
}

export function lastSets(k: string, exclude?: string) {
  for (const s of sessions()) {
    if (s.id === exclude || !s.ex[k]) continue;
    const d = s.ex[k].filter((x) => x.ok);
    if (d.length) return d;
  }
  return null;
}
/** The next gym session in the rotation. Other activities (a walk, a sport) do not move it on. */
export function nextDay() {
  const done = sessions().find((s) => s.done && ORDER.includes(s.day));
  return done ? ORDER[(ORDER.indexOf(done.day) + 1) % ORDER.length] : ORDER[0];
}

/** What a session is called: the programme's name for a gym session, or what the person typed for an activity. */
export const sessionName = (s: Session): string => PROG[s.day]?.n ?? s.name ?? 'Activity';

/**
 * Logs something other than a gym session (a walk, a run, a sport, a home workout) as a finished session, so it
 * counts for the week. Returns null when the name is empty or the minutes are not between 1 and 600.
 */
export function logActivity(date: string, name: string, min: number, now = Date.now()): Session | null {
  const n = cleanName(name);
  if (!n || !Number.isInteger(min) || min < 1 || min > 600) return null;
  const s: Session = { id: `${date}-act-${uid()}`, day: 'other', name: n, min, date, ex: {}, t0: now, t1: now, done: 1 };
  S.lifts[s.id] = s;
  return s;
}

/** Changes a logged activity's name, minutes and day. False, changing nothing, for a gym workout or bad values. */
export function updateActivity(id: string, name: string, min: number, date: string): boolean {
  const s = S.lifts[id];
  const n = cleanName(name);
  if (!s || s.day !== 'other' || !n || !Number.isInteger(min) || min < 1 || min > 600) return false;
  Object.assign(s, { name: n, min, date });
  return true;
}

/** Removes a workout or activity for good. */
export function deleteSession(id: string): boolean {
  if (!S.lifts[id]) return false;
  delete S.lifts[id];
  if (S.active === id) S.active = null;
  return true;
}

/** Opens a finished gym workout again to fix its sets. Not while another workout is in progress. */
export function reopenSession(id: string): boolean {
  const s = S.lifts[id];
  if (!s || !PROG[s.day] || (S.active && S.active !== id)) return false;
  s.done = 0;
  S.active = id;
  return true;
}

/** Marks a workout finished. A workout that was opened again keeps the time it really ended. */
export function finishSession(s: Session, now = Date.now()) {
  s.done = 1;
  s.t1 ??= now;
  if (S.active === s.id) S.active = null;
}
