import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, type Session, type SetRow } from '../src/state';

const empty = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: '', r: '', ok: 0 }));
const session = (ex: Session['ex'], plan?: Session['plan']): Session => ({ id: 's1', day: 'UA', date: '2026-11-26', ex, ...(plan ? { plan } : {}), t0: Date.now(), done: 0 });

beforeEach(() => setState(defaultState()));

describe('the workout screen', () => {
  it('cannot be broken by an odd exercise name in a restored backup', async () => {
    const { vSession } = await import('../src/views/train');
    const odd = 'u:Fly" onclick="alert(1)';
    const tag = 'u:<b>Row</b>';
    const s = session({ [odd]: empty(2), [tag]: empty(1) }, [
      [odd, 2, '8-12', 90],
      [tag, 1, '8-12', 90],
    ]);
    S.lifts.s1 = s;
    S.active = 's1';
    const html = vSession(s);
    expect(html).not.toContain('onclick="alert');
    expect(html).not.toContain('<b>Row');
    const ids = [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z][\w-]*$/);
  });

  it('draws your own exercise, which has no demo photo, and leaves the built-in ones to their photos', async () => {
    const { vSession } = await import('../src/views/train');
    const s = session({ 'u:Goblet squat': empty(2), bench: empty(1) }, [
      ['u:Goblet squat', 2, '8-12', 90],
      ['bench', 1, '5-8', 150],
    ]);
    S.lifts.s1 = s;
    S.active = 's1';
    const html = vSession(s);
    expect(html.match(/class="exart"/g)).toHaveLength(1);
    expect(html).toContain('data-pose="squat"');
  });

  it('gives every exercise an element id without spaces, one per exercise, so it can be scrolled to', async () => {
    const { exDomId } = await import('../src/views/train');
    expect(exDomId('bench')).toBe('ex-bench');
    expect(exDomId('u:Cable fly')).toMatch(/^ex-[\w-]+$/);
    expect(new Set(['u:A b', 'u:A_b', 'u:A-b', 'u:Ab', 'u:A:b'].map(exDomId)).size).toBe(5);
  });
});

describe('the round + during a workout', () => {
  // It sits over the tick column, so a tap meant for a set opened Quick add instead.
  it('is hidden on Train only while a workout is open', async () => {
    const { fabHidden } = await import('../src/app');
    expect(fabHidden('train', '2026-12-10-UA')).toBe(true);
    expect(fabHidden('train', null)).toBe(false);
    expect(fabHidden('today', 'x')).toBe(false);
    expect(fabHidden('meals', '2026-12-10-UA')).toBe(false);
  });
});

describe('the Train screen between workouts', () => {
  it('asks for the person’s own step goal on rest days', async () => {
    const { vTrain } = await import('../src/views/train');
    S.prefs.stepGoal = 8000;
    const html = vTrain();
    expect(html).toContain('8,000 steps');
    expect(html).not.toContain('10,000');
  });
});

describe('changing an exercise', () => {
  it('puts your own exercise and Remove above the long list of everything else', async () => {
    const { exchangeSheet } = await import('../src/views/train');
    const s = session({});
    const { body } = exchangeSheet(s, 'bench');
    const at = (x: string) => {
      const i = body.indexOf(x);
      expect(i, x).toBeGreaterThanOrEqual(0);
      return i;
    };
    expect(at('Works the same muscles')).toBeLessThan(at('data-form="exown"'));
    expect(at('data-form="exown"')).toBeLessThan(at('Everything else'));
    expect(at('data-act="exdrop"')).toBeLessThan(at('Everything else'));
  });

  it('when adding, offers your own exercise before the list to pick from', async () => {
    const { exchangeSheet } = await import('../src/views/train');
    const { body } = exchangeSheet(session({}), null);
    expect(body.indexOf('data-form="exown"')).toBeGreaterThanOrEqual(0);
    expect(body.indexOf('data-form="exown"')).toBeLessThan(body.indexOf('data-act="exto"'));
    expect(body).not.toContain('data-act="exdrop"');
  });
});

describe('logging an activity for a day', () => {
  it('opens on the day it was asked for, and says so when that is not today', async () => {
    const { activitySheet } = await import('../src/views/train');
    const y = activitySheet('2026-11-25', '2026-11-26');
    expect(y.body).toMatch(/name="date"[^>]*value="2026-11-25"/);
    expect(y.sub).toBe('For yesterday · It counts for your week');
    const t = activitySheet('2026-11-26', '2026-11-26');
    expect(t.body).toMatch(/name="date"[^>]*value="2026-11-26"/);
    expect(t.sub).toBe('It counts for your week');
  });
});
