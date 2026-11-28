import { describe, expect, it } from 'vitest';
import { goalDate, type WEntry } from '../src/trend';
import { addDays } from '../src/util';

/** A weigh-in every other day for `days` days ending `end`, falling `perWeek` kg a week from `from`. */
const falling = (end: string, days: number, from: number, perWeek: number): WEntry[] =>
  Array.from({ length: Math.floor(days / 2) + 1 }, (_, i) => {
    const d = addDays(end, -days + i * 2);
    return [d, from - (perWeek / 7) * i * 2] as WEntry;
  });

describe('goal date', () => {
  it('waits for about two weeks of weigh-ins', () => {
    expect(goalDate([['2026-11-28', 98], ['2026-11-29', 97.8]], 86)).toEqual({ kind: 'wait' });
  });
  it('projects the date the 7-day average reaches the goal at the current rate', () => {
    const es = falling('2026-11-29', 28, 98, 0.5);
    const g = goalDate(es, 86);
    expect(g.kind).toBe('date');
    // about 10 kg to go at 0.5 kg a week is about 20 weeks
    if (g.kind === 'date') expect(g.date > '2027-04-01' && g.date < '2027-05-15').toBe(true);
  });
  it('says so when the weight is not going down', () => {
    expect(goalDate(falling('2026-11-29', 28, 98, -0.2), 86)).toEqual({ kind: 'flat' });
  });
  it('says the goal is reached when the average is at or under it', () => {
    expect(goalDate(falling('2026-11-29', 28, 87, 0.5), 86)).toEqual({ kind: 'reached' });
  });
  it('does not promise a date more than two years away', () => {
    expect(goalDate(falling('2026-11-29', 28, 120, 0.07), 70)).toEqual({ kind: 'flat' });
  });
});
