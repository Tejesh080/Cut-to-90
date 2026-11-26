import { describe, expect, it } from 'vitest';
import type { Session, SetRow } from '../src/state';
import type { Prescription } from '../src/data/workouts';
import { restLeft, sessionProgress, sessionPrs, sessionSummary } from '../src/session';

const PLAN: Prescription[] = [
  ['bench', 2, '5-8', 150],
  ['row', 2, '6-10', 120],
  ['plank', 2, '30-45 s', 45],
];
const set = (kg: number | '', r: number | '', ok: 0 | 1 = 1): SetRow => ({ kg, r, ok });
const sess = (id: string, date: string, ex: Session['ex'], done: 0 | 1 = 1, t0 = 0, t1?: number): Session => ({ id, day: 'UA', date, ex, t0, t1, done });

describe('session progress', () => {
  it('counts ticked sets against all sets and finds the first exercise with work left', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8), set(60, 7)], row: [set(50, 10), set(50, '', 0)], plank: [set('', '', 0), set('', '', 0)] }, 0);
    const p = sessionProgress(s, PLAN);
    expect(p.done).toBe(3);
    expect(p.total).toBe(6);
    expect(p.current).toBe('row');
  });
  it('leaves timed holds out of the volume', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8)], row: [set(50, 10)], plank: [set(10, 45)] }, 0);
    expect(sessionProgress(s, PLAN).volume).toBe(60 * 8 + 50 * 10);
  });
  it('has no current exercise once every set is ticked', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8)], row: [set(50, 10)], plank: [set('', 30)] }, 0);
    expect(sessionProgress(s, PLAN).current).toBeNull();
  });
  it('ignores sets of exercises that are not in the plan', () => {
    const s = sess('a', '2026-11-26', { bench: [set(60, 8)], curl: [set(10, 12)] }, 0);
    const p = sessionProgress(s, PLAN);
    expect(p.total).toBe(1);
    expect(p.volume).toBe(480);
  });
});

describe('personal bests', () => {
  const history = [sess('old', '2026-11-20', { bench: [set(60, 8)], row: [set(50, 10)] })];
  it('flags a lift whose best estimated one-rep max beats every earlier session', () => {
    const s = sess('new', '2026-11-26', { bench: [set(62.5, 8), set(60, 8)], row: [set(50, 9)] }, 0);
    expect(sessionPrs(s, history, PLAN)).toEqual([{ k: 'bench', kg: 62.5, r: 8 }]);
  });
  it('does not call a first-ever log a personal best', () => {
    const s = sess('new', '2026-11-26', { bench: [set(40, 8)], row: [set(70, 10)] }, 0);
    expect(sessionPrs(s, [], PLAN)).toEqual([]);
  });
  it('skips unticked sets, timed holds, unfinished sessions and the session itself', () => {
    const s = sess('new', '2026-11-26', { bench: [set(100, 8, 0)], plank: [set(20, 60)] }, 0);
    const hist = [...history, sess('open', '2026-11-25', { bench: [set(10, 1)] }, 0), s];
    expect(sessionPrs(s, hist, PLAN)).toEqual([]);
  });
  it('does not count a tie as a personal best', () => {
    const s = sess('new', '2026-11-26', { bench: [set(60, 8)] }, 0);
    expect(sessionPrs(s, history, PLAN)).toEqual([]);
  });
});

describe('session summary', () => {
  it('reports sets, volume, whole minutes and personal bests', () => {
    const s = sess('new', '2026-11-26', { bench: [set(65, 6), set(60, 8)], row: [set(50, '', 0)] }, 1, 0, 47.4 * 60000);
    const sum = sessionSummary(s, [sess('old', '2026-11-20', { bench: [set(60, 8)] })], PLAN, 99e9);
    expect(sum).toEqual({ sets: 2, volume: 65 * 6 + 60 * 8, minutes: 47, prs: [{ k: 'bench', kg: 65, r: 6 }] });
  });
  it('times an unfinished session up to now and never reports zero minutes', () => {
    const s = sess('new', '2026-11-26', {}, 0, 1000);
    expect(sessionSummary(s, [], PLAN, 1000 + 20000).minutes).toBe(1);
  });
});

describe('rest timer', () => {
  it('reports seconds left and the share of the rest still to go', () => {
    expect(restLeft({ end: 60_000, total: 120 }, 0)).toEqual({ left: 60, frac: 0.5 });
    expect(restLeft({ end: 60_000, total: 120 }, 70_000)).toEqual({ left: -10, frac: 0 });
  });
});

describe('training week strip', () => {
  it('marks done days, missed gym days, upcoming gym days and today', async () => {
    const { trainWeek } = await import('../src/views/train');
    // Thursday 26 November 2026; gym Mon, Tue, Thu, Sat; trained Monday only
    const w = trainWeek('2026-11-26', [0, 1, 3, 5], new Set([0]));
    expect(w.map((d) => d.cls)).toEqual(['did', 'gym miss', '', 'gym', '', 'gym', '']);
    expect(w.map((d) => d.now)).toEqual([false, false, false, true, false, false, false]);
    expect(w[1].label).toBe('Tuesday, gym day, missed');
    expect(w[0].day).toBe(23);
  });
});

describe('sets and reps label', () => {
  it('keeps the numbers on one line and only lets "each leg" wrap', async () => {
    const { setsReps } = await import('../src/views/train');
    expect(setsReps(4, '5-8')).toBe('<span class="nw">4 × 5-8</span>');
    expect(setsReps(3, '8-12 each leg')).toBe('<span class="nw">3 × 8-12</span> each leg');
    expect(setsReps(3, '30-45 s')).toBe('<span class="nw">3 × 30-45 s</span>');
  });
});
