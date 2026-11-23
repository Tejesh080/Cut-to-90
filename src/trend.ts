import { addDays, daysBetween, sum } from './util';

export type WEntry = [string, number];
export const wEntries = (w: Record<string, number>): WEntry[] =>
  Object.entries(w)
    .filter((e) => Number.isFinite(e[1]))
    .sort((a, b) => a[0].localeCompare(b[0]));

export function avg7(es: WEntry[], date: string): number | null {
  const lo = addDays(date, -6);
  const v = es.filter((e) => e[0] >= lo && e[0] <= date).map((e) => e[1]);
  return v.length ? sum(v, (x) => x) / v.length : null;
}

/** Least-squares slope over the last 4 weeks, in kg per week. Needs 5+ weigh-ins over 10+ days. */
export function weeklyRate(es: WEntry[]): number | null {
  if (!es.length) return null;
  const last = es[es.length - 1][0];
  const span = es.filter((e) => e[0] >= addDays(last, -27));
  if (span.length < 5 || daysBetween(span[0][0], last) < 10) return null;
  const xs = span.map((e) => daysBetween(span[0][0], e[0]));
  const ys = span.map((e) => e[1]);
  const mx = sum(xs, (x) => x) / xs.length;
  const my = sum(ys, (y) => y) / ys.length;
  const den = sum(xs, (x) => (x - mx) ** 2);
  if (!den) return null;
  return (sum(xs.map((x, i) => (x - mx) * (ys[i] - my)), (v) => v) / den) * 7;
}

/** True when the 7-day average moved less than 0.2 kg over the last 3 weeks. */
export function stalled(es: WEntry[]): { from: number; to: number } | null {
  if (!es.length) return null;
  const last = es[es.length - 1][0];
  if (es[0][0] > addDays(last, -21)) return null;
  const to = avg7(es, last);
  const from = avg7(es, addDays(last, -21));
  if (to == null || from == null) return null;
  return to > from - 0.2 ? { from, to } : null;
}

