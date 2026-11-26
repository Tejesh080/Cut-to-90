import { describe, expect, it } from 'vitest';
import { mealFromEntries, recipeServing } from '../src/recipe';
import { I, NKEYS, type NVec } from '../src/nutrients';
import type { Entry } from '../src/state';

const v = (kcal: number, protein: number, fibre: number | null = 1): NVec => {
  const out: NVec = NKEYS.map(() => 0);
  out[I.kcal] = kcal;
  out[I.protein] = protein;
  out[I.fibre] = fibre;
  return out;
};
const entry = (name: string, g: number | null, vec: NVec, extra: Partial<Entry> = {}): Entry => ({ id: name, slot: 'l', name, fid: 7, g, v: vec, t: 0, ...extra });

describe('saving foods eaten together as one meal', () => {
  const tenders = entry('Chicken tenders', 300, v(720, 44));
  const bread = entry('Bread, whole wheat', 150, v(381, 18));
  const butter = entry('Butter', 15, v(111, 0));

  it('makes one food whose serving is the whole meal', () => {
    const m = mealFromEntries('u-1', '  Tenders and bread  ', [tenders, bread, butter])!;
    expect(m.name).toBe('Tenders and bread');
    expect(m.src).toBe('u');
    expect(m.portions[0]).toEqual(['1 serving', 465]);
    const one = recipeServing(m);
    expect(one[I.kcal]!).toBeGreaterThan(1205);
    expect(one[I.kcal]!).toBeLessThan(1219);
    expect(Math.round(one[I.protein]!)).toBe(62);
  });

  it('keeps what it was made of, so it can be opened and changed later', () => {
    const m = mealFromEntries('u-1', 'Lunch', [tenders, bread])!;
    expect(m.recipe!.items.map((i) => [i.f.name, i.g])).toEqual([['Chicken tenders', 300], ['Bread, whole wheat', 150]]);
    expect(m.recipe!.servings).toBe(1);
  });

  it('takes a quick add with no weight as it is', () => {
    const quick = entry('Dinner at a friend', null, v(650, 30), { fid: null });
    const m = mealFromEntries('u-2', 'Dinner out', [quick, butter])!;
    const one = recipeServing(m);
    expect(Math.round(one[I.kcal]! / 10)).toBe(76);
  });

  it('marks a nutrient as "at least" when one of the foods has no data for it', () => {
    const noFibre = entry('Mystery', 100, v(200, 5, null));
    const m = mealFromEntries('u-3', 'Mixed', [tenders, noFibre])!;
    expect(m.x).toContain('fibre');
  });

  it('carries over an "at least" mark a logged food already had', () => {
    const partly = entry('Plan meal', 400, v(600, 40, 6), { x: ['fibre'] });
    const m = mealFromEntries('u-5', 'With a plan meal', [tenders, partly])!;
    expect(m.x).toEqual(['fibre']);
  });

  it('needs a name and at least one food', () => {
    expect(mealFromEntries('u-4', '   ', [tenders])).toBeNull();
    expect(mealFromEntries('u-4', 'Empty', [])).toBeNull();
  });
});

describe('a saved meal that is opened and saved again', () => {
  it('keeps the "at least" mark of a food that was only partly known when it was logged', async () => {
    const { buildRecipe } = await import('../src/recipe');
    const partial = entry('Home sauce', 200, v(180, 4), { x: ['fibre'] });
    const m = mealFromEntries('u-2', 'Sauce and bread', [partial, entry('Bread', 100, v(250, 9))])!;
    expect(m.x).toEqual(['fibre']);
    const again = buildRecipe(m.id as string, m.name, m.recipe!.items, 1, null);
    expect(again.x).toEqual(['fibre']);
  });
});
