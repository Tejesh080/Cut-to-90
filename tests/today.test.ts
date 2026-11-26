import { beforeEach, describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import { defaultState, type Entry } from '../src/state';
import { streak } from '../src/logic';
import { greeting, pendingPlan, ringOff, weekStrip } from '../src/views/todaybits';
import { resetTweens, rollDigits, settle, tw } from '../src/motion';

const NV = (kcal: number, protein: number) => [kcal, protein, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const entry = (slot: Entry['slot'], kcal: number, protein: number): Entry => ({ id: Math.random().toString(36), slot, name: 'x', fid: null, g: null, v: NV(kcal, protein), t: 0 });

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
  resetTweens();
});

describe('Today header', () => {
  it('greets by time of day', () => {
    expect(greeting(7)).toBe('Good morning');
    expect(greeting(12)).toBe('Good afternoon');
    expect(greeting(16)).toBe('Good afternoon');
    expect(greeting(17)).toBe('Good evening');
    expect(greeting(23)).toBe('Good evening');
  });
  it('counts a logging streak back from today, or from yesterday while today is empty', () => {
    const s = defaultState();
    s.days['2026-11-24'] = { e: [entry('b', 500, 30)] };
    s.days['2026-11-25'] = { e: [entry('b', 500, 30)] };
    expect(streak('2026-11-26', s.days)).toBe(2);
    s.days['2026-11-26'] = { e: [entry('l', 500, 30)] };
    expect(streak('2026-11-26', s.days)).toBe(3);
    s.days['2026-11-25'] = { e: [] };
    expect(streak('2026-11-26', s.days)).toBe(1);
    expect(streak('2026-11-26', {})).toBe(0);
  });
});

describe('rings and week strip', () => {
  it('fills a ring in proportion and clamps it at empty and full', () => {
    expect(ringOff(100, 0, 2000)).toBe('100.00');
    expect(ringOff(100, 1000, 2000)).toBe('50.00');
    expect(ringOff(100, 5000, 2000)).toBe('0.00');
    expect(ringOff(100, 50, 0)).toBe('100.00');
  });
  it('lists the last seven days ending today with what was eaten', async () => {
    const { S } = await import('../src/app');
    S.days['2026-11-23'] = { e: [entry('b', 600, 40), entry('d', 900, 50)] };
    const w = weekStrip('2026-11-26');
    expect(w).toHaveLength(7);
    expect(w[0].date).toBe('2026-11-20');
    expect(w[6]).toMatchObject({ date: '2026-11-26', isToday: true, letter: 'T', day: 26 });
    expect(w[3]).toMatchObject({ date: '2026-11-23', kcal: 1500, protein: 90, letter: 'M' });
    expect(w[4].kcal).toBe(0);
  });
});

describe('plan nudge', () => {
  it('offers plan meals that are neither logged nor hidden, and none with the plan off', async () => {
    const { S } = await import('../src/app');
    S.days['2026-11-26'] = { e: [entry('b', 600, 40)], hide: { s: 1 } };
    expect(pendingPlan('2026-11-26')).toEqual(['l', 'd']);
    S.prefs.plan = false;
    expect(pendingPlan('2026-11-26')).toEqual([]);
  });
});

describe('tweened values', () => {
  it('starts a value at its first-time value, then from the last shown one', () => {
    expect(tw('a', 'width', '40%', '0%')).toBe('width:0%');
    settle({ querySelector: () => null } as unknown as ParentNode);
    expect(tw('a', 'width', '60%', '0%')).toBe('width:40%');
  });
  it('rolls digits per place and keeps separators', () => {
    const h = rollDigits('k', '1,385');
    expect(h.match(/class="dcol"/g)).toHaveLength(4);
    expect(h).toContain('<span class="dsep">,</span>');
    expect(h).toContain('translateY(0%)');
  });
  it('sizes each digit window from the digit itself, so it grows with Android text size', () => {
    // Android's text size setting scales glyphs but not em lengths, so the window can't be an em height.
    const h = rollDigits('k', '1,385');
    expect([...h.matchAll(/class="dcol" data-d="(\d)"/g)].map((m) => m[1])).toEqual(['1', '3', '8', '5']);
  });
});
