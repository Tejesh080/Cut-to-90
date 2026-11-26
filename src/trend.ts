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


// ---------- Trends chart ----------
export type Metric = 'w' | 'k' | 'p';
/** One day on the Trends chart: the day's value (weigh-in, kcal or protein; null when nothing was logged) and, for weight, the 7-day average. */
export interface TrendPt {
  d: string;
  v: number | null;
  a: number | null;
}

/**
 * The last `n` days ending `end`, oldest first. For weight, `a` is the 7-day average wherever there is a weigh-in in
 * the 7 days up to that day. For calories and protein, days with nothing eaten are null rather than zero.
 */
export function trendSeries(m: Metric, n: number, end: string, weights: Record<string, number>, eaten: (d: string) => { kcal: number; protein: number }): TrendPt[] {
  const es = m === 'w' ? wEntries(weights) : [];
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(end, i - n + 1);
    if (m === 'w') return { d, v: Number.isFinite(weights[d]) ? weights[d] : null, a: avg7(es, d) };
    const t = eaten(d);
    const v = m === 'k' ? t.kcal : t.protein;
    return { d, v: t.kcal > 0 ? v : null, a: null };
  });
}

/** Headline for a series: weight gives the latest average and the change over the range; food gives the average of logged days. */
export function trendSummary(m: Metric, pts: TrendPt[]): { now: number | null; change: number | null; days: number } {
  if (m === 'w') {
    const av = pts.filter((p) => p.a != null).map((p) => p.a!);
    return { now: av.length ? av[av.length - 1] : null, change: av.length > 1 ? av[av.length - 1] - av[0] : null, days: pts.filter((p) => p.v != null).length };
  }
  const vals = pts.filter((p) => p.v != null).map((p) => p.v!);
  return { now: vals.length ? sum(vals, (x) => x) / vals.length : null, change: null, days: vals.length };
}
