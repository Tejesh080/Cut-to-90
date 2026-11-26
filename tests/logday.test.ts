import { describe, expect, it } from 'vitest';
import { dayChoice, nutrientChips, pickedDay, whereLabel } from '../src/foodlog';
import { I, NKEYS, type NVec } from '../src/nutrients';

const T = '2026-11-26'; // a Thursday

describe('picking the day inside the log sheet', () => {
  it('knows which day chip is on', () => {
    expect(dayChoice('2026-11-26', T)).toBe('today');
    expect(dayChoice('2026-11-25', T)).toBe('yesterday');
    expect(dayChoice('2026-11-20', T)).toBe('other');
  });

  it('accepts a picked day from the last year and nothing else', () => {
    expect(pickedDay('2026-11-20', T)).toBe('2026-11-20');
    expect(pickedDay('2026-11-26', T)).toBe('2026-11-26');
    expect(pickedDay('2025-11-25', T)).toBe('2025-11-25'); // 366 days back, the same limit as editing
    expect(pickedDay('2025-11-24', T)).toBeNull(); // older than that
    expect(pickedDay('2026-11-27', T)).toBeNull(); // tomorrow
    expect(pickedDay('', T)).toBeNull(); // the picker was cleared
    expect(pickedDay('26/11/2026', T)).toBeNull();
  });
});

describe('saying where a food went', () => {
  it('names the meal alone for today', () => {
    expect(whereLabel('l', '2026-11-26', T)).toBe('lunch');
  });
  it("says yesterday's meal for yesterday", () => {
    expect(whereLabel('d', '2026-11-25', T)).toBe("yesterday's dinner");
  });
  it('names the day for anything older', () => {
    expect(whereLabel('b', '2026-11-23', T)).toBe('breakfast on Mon 23 Nov');
  });
});

describe('the nutrient chips on a logged food', () => {
  const v = (set: Partial<Record<(typeof NKEYS)[number], number | null>>): NVec => {
    const out: NVec = NKEYS.map(() => 0);
    for (const [k, x] of Object.entries(set)) out[I[k as (typeof NKEYS)[number]]] = x as number | null;
    return out;
  };

  it('shows fibre, sugar, saturated fat and sodium in plain words', () => {
    expect(nutrientChips(v({ fibre: 13.52, sugar: 7.2, satfat: 15.94, sodium: 2411.4 }))).toEqual([
      { k: 'fi', text: '14 g fibre' },
      { k: 'su', text: '7.2 g sugar' },
      { k: 'sf', text: '16 g sat fat' },
      { k: 'na', text: '2,411 mg sodium' },
    ]);
  });

  it('leaves out a nutrient the food has no data for, instead of showing a false zero', () => {
    const chips = nutrientChips(v({ fibre: null, sugar: 0, satfat: null, sodium: 9 }));
    expect(chips.map((c) => c.k)).toEqual(['su', 'na']);
    expect(chips[0].text).toBe('0 g sugar');
  });
});
