import { describe, expect, it } from 'vitest';
import { csvCell, foodLogCsv } from '../src/export';
import type { DayLog, Entry } from '../src/state';
import { NKEYS } from '../src/nutrients';

const v = (kcal: number, protein: number, carbs: number, fat: number, fibre: number) =>
  NKEYS.map((k) => ({ kcal, protein, carbs, fat, fibre })[k as 'kcal'] ?? 0);
const e = (slot: Entry['slot'], name: string, g: number | null, vec = v(100.4, 5.26, 10, 3, 2)): Entry => ({ id: name, slot, name, fid: null, g, v: vec, t: 0 });

describe('food log export', () => {
  it('lists every entry by date and meal with energy and macros', () => {
    const days: Record<string, DayLog> = {
      '2026-11-26': { e: [e('d', 'Dal', 200), e('b', 'Poha', 150)] },
      '2026-11-25': { e: [e('l', 'Roti', 72)] },
      '2026-11-24': { e: [] },
    };
    const lines = foodLogCsv(days).trim().split('\r\n');
    expect(lines[0]).toBe('Date,Meal,Food,Grams,Energy (kcal),Protein (g),Carbs (g),Fat (g),Fibre (g)');
    expect(lines.slice(1)).toEqual(['2026-11-25,Lunch,Roti,72,100,5.3,10,3,2', '2026-11-26,Breakfast,Poha,150,100,5.3,10,3,2', '2026-11-26,Dinner,Dal,200,100,5.3,10,3,2']);
  });
  it('leaves grams empty for quick adds', () => {
    expect(foodLogCsv({ '2026-11-26': { e: [e('s', 'Snack at work', null)] } })).toContain('2026-11-26,Snacks,Snack at work,,100');
  });
});

describe('csv cells', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Rice, cooked')).toBe('"Rice, cooked"');
    expect(csvCell('6" roti')).toBe('"6"" roti"');
    expect(csvCell('a\nb')).toBe('"a\nb"');
    expect(csvCell('Dal')).toBe('Dal');
  });
  it('stops a name from running as a spreadsheet formula', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+91 snack')).toBe("'+91 snack");
    expect(csvCell('@home')).toBe("'@home");
    expect(csvCell('-')).toBe("'-");
  });
});
