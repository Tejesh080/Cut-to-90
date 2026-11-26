import { S } from './app';
import { findEntry, totals } from './logic';
import { EDIT_DAYS_BACK } from './entryedit';
import { I, val, type NVec } from './nutrients';
import { SLOT_NAME, type DayLog, type Entry, type Slot } from './state';
import { addDays, dayLabel, fmt } from './util';

// The food log: every day with food on it, for looking back and fixing what was logged.

export interface LogDay {
  date: string;
  entries: Entry[];
  kcal: number;
  protein: number;
}

/** Days with food logged, newest first, each with its foods in the order they were eaten. */
export function logDays(limit = Infinity, days: Record<string, DayLog> = S.days): LogDay[] {
  return Object.keys(days)
    .filter((d) => days[d].e.length)
    .sort()
    .reverse()
    .slice(0, limit)
    .map((date) => {
      const entries = [...days[date].e].sort((a, b) => a.t - b.t);
      const t = totals(entries);
      return { date, entries, kcal: val(t, 'kcal'), protein: val(t, 'protein') };
    });
}

/** Average calories and protein over the days with food logged in the seven days ending today. */
export function weekSummary(todayIso: string, days: Record<string, DayLog> = S.days) {
  const from = addDays(todayIso, -6);
  const week = logDays(Infinity, days).filter((d) => d.date >= from && d.date <= todayIso);
  const n = week.length;
  const avg = (f: (d: LogDay) => number) => (n ? Math.round(week.reduce((a, d) => a + f(d), 0) / n) : 0);
  return { days: n, kcal: avg((d) => d.kcal), protein: avg((d) => d.protein) };
}

/** What has been added since the food sheet opened, for the "added so far" card. Foods deleted since are left out. */
export function addedSummary(ids: readonly string[]) {
  const es = ids.map((id) => findEntry(id)?.e).filter((e): e is Entry => !!e);
  const t = totals(es);
  return { n: es.length, kcal: Math.round(val(t, 'kcal')), protein: Math.round(val(t, 'protein')), names: es.map((e) => e.name).join(', ') };
}

// ---------- choosing the day inside the log sheet ----------

/** Which of the day chips in the log sheet is on. */
export function dayChoice(date: string, todayIso: string): 'today' | 'yesterday' | 'other' {
  return date === todayIso ? 'today' : date === addDays(todayIso, -1) ? 'yesterday' : 'other';
}

/** The day a picked date means for logging: any day in the last year up to today. Anything else is refused. */
export function pickedDay(value: string, todayIso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value <= todayIso && value >= addDays(todayIso, -EDIT_DAYS_BACK) ? value : null;
}

/** Where a food went, for the message after logging: "lunch", "yesterday's lunch" or "lunch on Mon 23 Nov". */
export function whereLabel(slot: Slot, date: string, todayIso: string): string {
  const meal = SLOT_NAME[slot].toLowerCase();
  const c = dayChoice(date, todayIso);
  return c === 'today' ? meal : c === 'yesterday' ? `yesterday's ${meal}` : `${meal} on ${dayLabel(date, todayIso)}`;
}

/** Fibre, sugar, saturated fat and sodium of one food as short chip texts. A nutrient with no data is left out. */
export function nutrientChips(v: NVec): { k: 'fi' | 'su' | 'sf' | 'na'; text: string }[] {
  const g = (x: number) => (x < 10 ? String(Math.round(x * 10) / 10) : fmt(Math.round(x)));
  const out: { k: 'fi' | 'su' | 'sf' | 'na'; text: string }[] = [];
  const add = (k: 'fi' | 'su' | 'sf' | 'na', x: number | null, text: (x: number) => string) => {
    if (x != null) out.push({ k, text: text(x) });
  };
  add('fi', v[I.fibre], (x) => `${g(x)} g fibre`);
  add('su', v[I.sugar], (x) => `${g(x)} g sugar`);
  add('sf', v[I.satfat], (x) => `${g(x)} g sat fat`);
  add('na', v[I.sodium], (x) => `${fmt(Math.round(x))} mg sodium`);
  return out;
}
