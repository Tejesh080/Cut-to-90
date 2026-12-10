import { describe, expect, it } from 'vitest';
import { REMIND_IDS, isReminderId, planReminders, validTime, type DayFacts } from '../src/reminders';
import { iso } from '../src/util';

// Thursday 26 November 2026, 10:15 local time
const NOW = new Date(2026, 10, 26, 10, 15);
const none: DayFacts = { weighed: false, logged: 0, trained: false };
const facts = (over: Record<string, Partial<DayFacts>> = {}) => (d: string): DayFacts => ({ ...none, ...(over[d] ?? {}) });
const GYM = [0, 1, 3, 4]; // Mon, Tue, Thu, Fri

describe('reminder plan', () => {
  it('plans nothing when every reminder is off', () => {
    expect(planReminders(NOW, {}, GYM, 'Upper A', facts())).toEqual([]);
  });
  it('plans a week of evening log reminders, skipping times already past', () => {
    const p = planReminders(NOW, { log: '20:30' }, GYM, 'Upper A', facts());
    expect(p).toHaveLength(7);
    expect(iso(p[0].at)).toBe('2026-11-26');
    expect([p[0].at.getHours(), p[0].at.getMinutes()]).toEqual([20, 30]);
    expect(iso(p[6].at)).toBe('2026-12-02');
    const early = planReminders(NOW, { log: '09:00' }, GYM, 'Upper A', facts());
    expect(iso(early[0].at)).toBe('2026-11-27');
    expect(early).toHaveLength(6);
  });
  it("skips today's log reminder once three things are logged", () => {
    const p = planReminders(NOW, { log: '20:30' }, GYM, 'Upper A', facts({ '2026-11-26': { logged: 3 } }));
    expect(iso(p[0].at)).toBe('2026-11-27');
  });
  it("skips today's weigh-in reminder once weighed", () => {
    const n = new Date(2026, 10, 26, 6, 0);
    expect(iso(planReminders(n, { weigh: '07:30' }, GYM, 'Upper A', facts())[0].at)).toBe('2026-11-26');
    expect(iso(planReminders(n, { weigh: '07:30' }, GYM, 'Upper A', facts({ '2026-11-26': { weighed: true } }))[0].at)).toBe('2026-11-27');
  });
  it('keeps the weigh-in reminder short, without repeating the 7-day average advice', () => {
    const n = new Date(2026, 10, 26, 6, 0);
    expect(planReminders(n, { weigh: '07:30' }, GYM, 'Upper A', facts())[0].body).toBe('Same scale, before breakfast.');
  });
  it('reminds about training only on planned gym days, naming the next session', () => {
    const p = planReminders(NOW, { gym: '18:00' }, GYM, 'Lower B', facts());
    expect(p.map((r) => iso(r.at))).toEqual(['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01']);
    expect(p[0].title).toContain('Lower B');
  });
  it("skips today's gym reminder after a workout", () => {
    const p = planReminders(NOW, { gym: '18:00' }, GYM, 'Lower B', facts({ '2026-11-26': { trained: true } }));
    expect(iso(p[0].at)).toBe('2026-11-27');
  });
  it('gives every reminder a stable id in its own range', () => {
    const p = planReminders(NOW, { weigh: '23:00', log: '23:00', gym: '23:00' }, GYM, 'Upper A', facts());
    const ids = p.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every(isReminderId)).toBe(true);
    expect(p.find((r) => r.kind === 'weigh')!.id).toBe(REMIND_IDS.weigh);
    expect(isReminderId(42)).toBe(false);
  });
  it('accepts only real 24-hour times', () => {
    expect(validTime('07:30')).toBe(true);
    expect(validTime('23:59')).toBe(true);
    expect(validTime('24:00')).toBe(false);
    expect(validTime('7:30')).toBe(false);
    expect(validTime('')).toBe(false);
  });
});

describe('saved state', () => {
  it('loads old saves with reminders off and keeps reminder times', async () => {
    const { migrate } = await import('../src/state');
    const base = { days: {}, weights: {}, targets: {} };
    expect(migrate({ ...base, prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR' } }).prefs.remind).toBeUndefined();
    expect(migrate({ ...base, prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR', remind: { log: '21:00' } } }).prefs.remind).toEqual({ log: '21:00' });
  });
});
