import { S } from './app';
import { findEntry, totals } from './logic';
import { val } from './nutrients';
import type { DayLog, Entry } from './state';
import { addDays } from './util';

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
