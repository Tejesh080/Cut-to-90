// Pure helpers for the active workout screen and its finish summary.
import { e1rm, type Prescription } from './data/workouts';
import type { Session, SetRow } from './state';

const timed = (range: string) => /s$/.test(range);
const lifted = (x: SetRow) => !!x.ok && +x.kg > 0 && +x.r > 0;

export interface SessionProgress { done: number; total: number; volume: number; current: string | null }

/** Ticked sets against planned sets, kg x reps moved (timed holds left out), and the first exercise with work left. */
export function sessionProgress(s: Session, plan: Prescription[]): SessionProgress {
  let done = 0,
    total = 0,
    volume = 0,
    current: string | null = null;
  for (const [k, , range] of plan) {
    const sets = s.ex[k] ?? [];
    total += sets.length;
    for (const x of sets) {
      if (!x.ok) continue;
      done++;
      if (!timed(range)) volume += (+x.kg || 0) * (+x.r || 0);
    }
    if (current == null && sets.some((x) => !x.ok)) current = k;
  }
  return { done, total, volume, current };
}

export interface PR { k: string; kg: number; r: number }

const best = (sets: SetRow[] | undefined) => {
  let top: SetRow | null = null;
  for (const x of sets ?? []) if (lifted(x) && (!top || e1rm(+x.kg, +x.r) > e1rm(+top.kg, +top.r))) top = x;
  return top;
};

/** Lifts whose best estimated one-rep max this session beats every earlier finished session. A first-ever log is not a PR. */
export function sessionPrs(s: Session, history: Session[], plan: Prescription[]): PR[] {
  const out: PR[] = [];
  for (const [k, , range] of plan) {
    if (timed(range)) continue;
    const top = best(s.ex[k]);
    if (!top) continue;
    let prev = 0;
    for (const h of history) {
      if (h.id === s.id || !h.done) continue;
      const b = best(h.ex[k]);
      if (b) prev = Math.max(prev, e1rm(+b.kg, +b.r));
    }
    if (prev > 0 && e1rm(+top.kg, +top.r) > prev + 1e-9) out.push({ k, kg: +top.kg, r: +top.r });
  }
  return out;
}

export interface SessionSummary { sets: number; volume: number; minutes: number; prs: PR[] }

export function sessionSummary(s: Session, history: Session[], plan: Prescription[], now: number): SessionSummary {
  const p = sessionProgress(s, plan);
  const ms = (s.t1 ?? now) - s.t0;
  return { sets: p.done, volume: p.volume, minutes: Math.max(1, Math.floor(ms / 60000)), prs: sessionPrs(s, history, plan) };
}

/** Seconds left on a rest (negative once over) and the share still to go, for the draining bar. */
export function restLeft(r: { end: number; total: number }, now: number) {
  const ms = r.end - now;
  return { left: Math.ceil(ms / 1000), frac: Math.min(1, Math.max(0, ms / (r.total * 1000))) };
}
