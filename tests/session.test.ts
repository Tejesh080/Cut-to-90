import { describe, expect, it } from 'vitest';
import type { Session, SetRow } from '../src/state';
import type { Prescription } from '../src/data/workouts';
import { restLeft, sessionProgress, sessionPrs, nextStep, restAlert, rirOf, sessionSummary } from '../src/session';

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

describe('changing a workout while doing it', () => {
  const rows = (n: number) => Array.from({ length: n }, () => ({ kg: '' as const, r: '' as const, ok: 0 as const }));
  const start = async () => {
    const { PROG } = await import('../src/data/workouts');
    // planOf() and the change helpers read the person's programme from the shared state, so it must exist.
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    setState(defaultState());
    const s: import('../src/state').Session = { id: 'x', day: 'UA', date: '2026-11-26', ex: {}, t0: 0, done: 0 };
    for (const [k, n] of PROG.UA.x) s.ex[k] = rows(n);
    return s;
  };

  it('uses the programme until something is changed, then the workout keeps its own list', async () => {
    const { planOf, removeExercise } = await import('../src/session');
    const { PROG } = await import('../src/data/workouts');
    const s = await start();
    expect(planOf(s)).toEqual(PROG.UA.x);
    removeExercise(s, 'curl');
    expect(planOf(s).map((x) => x[0])).not.toContain('curl');
    expect(PROG.UA.x.map((x) => x[0])).toContain('curl'); // the programme itself is untouched
  });

  it('swaps an exercise in place, keeping its sets, reps and rest, with empty rows to fill', async () => {
    const { planOf, swapExercise } = await import('../src/session');
    const s = await start();
    s.ex.bench[0] = { kg: 60, r: 8, ok: 1 };
    expect(swapExercise(s, 'bench', 'incline')).toBe(true);
    expect(planOf(s)[0]).toEqual(['incline', 4, '5-8', 150]);
    expect(s.ex.bench).toBeUndefined();
    expect(s.ex.incline).toHaveLength(4);
    expect(s.ex.incline.every((x) => !x.ok && x.r === '')).toBe(true);
  });

  it('refuses a swap to an exercise already in the workout, or from one that is not', async () => {
    const { swapExercise } = await import('../src/session');
    const s = await start();
    expect(swapExercise(s, 'bench', 'row')).toBe(false);
    expect(swapExercise(s, 'squat', 'legpress')).toBe(false);
    expect(Object.keys(s.ex)).toHaveLength(7);
  });

  it('removes an exercise and its sets, but never the last one', async () => {
    const { planOf, removeExercise } = await import('../src/session');
    const s = await start();
    for (const k of ['row', 'ohp', 'pulldown', 'lateral', 'pushdown', 'curl']) expect(removeExercise(s, k)).toBe(true);
    expect(planOf(s).map((x) => x[0])).toEqual(['bench']);
    expect(Object.keys(s.ex)).toEqual(['bench']);
    expect(removeExercise(s, 'bench')).toBe(false);
  });

  it('adds an exercise at the end with three sets to fill, once', async () => {
    const { addExercise, planOf } = await import('../src/session');
    const s = await start();
    expect(addExercise(s, 'facepull')).toBe(true);
    expect(planOf(s).at(-1)).toEqual(['facepull', 3, '8-12', 90]);
    expect(s.ex.facepull).toHaveLength(3);
    expect(addExercise(s, 'facepull')).toBe(false);
  });

  it('takes an exercise of your own by name', async () => {
    const { addExercise, customKey, exOf, planOf } = await import('../src/session');
    expect(customKey('  cable   fly ')).toBe('u:Cable fly');
    expect(customKey('   ')).toBeNull();
    // Only plain characters are kept, so a name can never break the page or the "exercise|set|field" keys.
    expect(customKey('<b>Fly</b> "45" | 30°')).toBe('u:BFly/b 45 30');
    expect(customKey('<>|"')).toBeNull();
    expect(customKey('x'.repeat(80))!.length).toBe(42);
    const s = await start();
    addExercise(s, customKey('cable fly')!);
    expect(exOf(planOf(s).at(-1)![0]).n).toBe('Cable fly');
    expect(exOf('bench').n).toBe('Barbell bench press');
  });

  it('suggests swaps that work the same muscles first', async () => {
    const { alternatives } = await import('../src/session');
    expect(alternatives('bench')[0]).toBe('incline');
    expect(alternatives('pulldown').slice(0, 2).sort()).toEqual(['pullup', 'row']);
    expect(alternatives('legcurl')).toContain('rdl');
    expect(alternatives('bench')).not.toContain('bench');
    expect(alternatives('bench')).not.toContain('squat');
    expect(alternatives('bench')).not.toContain('facepull'); // rear delts are no stand-in for a chest press
  });

  it('counts progress against the changed list', async () => {
    const { planOf, removeExercise, sessionProgress } = await import('../src/session');
    const s = await start();
    const before = sessionProgress(s, planOf(s)).total;
    removeExercise(s, 'curl');
    expect(sessionProgress(s, planOf(s)).total).toBe(before - 2);
  });
});

describe('rest alert while the app is in the background', () => {
  it('plans an alert at the end of a rest that is still running', () => {
    expect(restAlert({ end: 100_000, total: 90, name: 'Bench press' }, 40_000)).toEqual({ at: 100_000, title: 'Rest over', body: 'Next set of Bench press' });
  });
  it('plans nothing when there is no rest, it is over, or it was already shown', () => {
    expect(restAlert(null, 0)).toBeNull();
    expect(restAlert({ end: 100_000, total: 90, name: 'Squat' }, 100_000)).toBeNull();
    expect(restAlert({ end: 100_000, total: 90, name: 'Squat', done: true }, 50_000)).toBeNull();
  });
});

describe('reps left in the tank', () => {
  it('reads 0 to 3 from a set, and nothing from old sets or bad values', () => {
    expect(rirOf({ kg: 60, r: 8, ok: 1, rir: 2 })).toBe(2);
    expect(rirOf({ kg: 60, r: 8, ok: 1 })).toBeNull();
    expect(rirOf({ kg: 60, r: 8, ok: 1, rir: 9 } as never)).toBeNull();
    expect(rirOf({ kg: 60, r: 8, ok: 1, rir: 'x' } as never)).toBeNull();
  });
});

describe('what to do next time', () => {
  const set = (r: number, rir?: number) => ({ kg: 60, r, ok: 1 as const, ...(rir != null ? { rir } : {}) });
  it('adds weight once every set reached the top of the range', () => {
    expect(nextStep([set(12), set(12), set(12)], 3, 12, false)).toBe('You hit the top of the range: add 2.5 kg or the next dumbbell.');
  });
  it('adds more when every set had 2 or more reps left', () => {
    expect(nextStep([set(12, 2), set(12, 3), set(12, 2)], 3, 12, false)).toBe('You hit the top of the range with reps to spare: add 5 kg or two dumbbell steps.');
  });
  it('keeps the weight when the top was not reached', () => {
    expect(nextStep([set(12), set(10), set(9)], 3, 12, false)).toBe('Beat it by one rep on at least one set.');
  });
  it('suggests the same weight again when the last set went to failure short of the range', () => {
    expect(nextStep([set(9, 1), set(8, 0), set(6, 0)], 3, 12, false)).toBe('Same weight again and aim for one more rep. If reps keep dropping, rest a little longer.');
  });
  it('adds time for timed exercises', () => {
    expect(nextStep([set(45), set(45), set(45)], 3, 45, true)).toBe('Add 10 seconds or a plate on your back.');
  });
});
