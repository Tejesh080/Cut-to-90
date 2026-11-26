import { S } from '../app';
import { dayTotals, peekDay, planDayFor } from '../logic';
import { val } from '../nutrients';
import { SLOTS, type Slot } from '../state';
import { DAYS, addDays, clamp, parseDate } from '../util';

// Today's building blocks that need no page, kept apart from the view so tests can run them.


/** "Good morning" before noon, "Good afternoon" until 5 pm, then "Good evening". */
export const greeting = (h = new Date().getHours()) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/** Ring offset for a circle of circumference `c` filled to `x / of`, clamped to empty and full. */
export const ringOff = (c: number, x: number, of: number) => (c * (1 - clamp(of > 0 ? x / of : 0, 0, 1))).toFixed(2);

export interface WeekDay {
  date: string;
  letter: string;
  day: number;
  kcal: number;
  protein: number;
  isToday: boolean;
}
/** Seven days ending on `end` (today unless another day is being looked at), oldest first, with what was eaten on each. */
export function weekStrip(todayIso: string, end = todayIso): WeekDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(end, i - 6);
    const t = dayTotals(d);
    return { date: d, letter: DAYS[planDayFor(d)][0], day: parseDate(d).getDate(), kcal: val(t, 'kcal'), protein: val(t, 'protein'), isToday: d === todayIso };
  });
}

/** The day Today shows: the one asked for, unless it is missing, malformed or in the future. */
export function clampDay(v: string | null, todayIso: string): string {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= todayIso ? v : todayIso;
}
/** Where the week strip ends for the day being looked at: today for the last week, else three days after that day. */
export function stripEnd(view: string, todayIso: string): string {
  if (view >= addDays(todayIso, -6)) return todayIso;
  const end = addDays(view, 3);
  return end > todayIso ? todayIso : end;
}

/** Plan meals still waiting today (not logged, not hidden), for the "Log both" nudge. */
export function pendingPlan(d: string): Slot[] {
  if (!S.prefs.plan) return [];
  const L = peekDay(d);
  return SLOTS.filter((s) => !L?.hide?.[s] && !(L?.e ?? []).some((e) => e.slot === s));
}
