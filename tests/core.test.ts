import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { calcTargets, microTargets, bmr, I, checkCustomTargets, kcalFloor, type Profile } from '../src/nutrients';
import { setDB, search, forGrams, fromOFF, tokens, getFood, defaultGrams } from '../src/foods';
import { avg7, weeklyRate, stalled, wEntries } from '../src/trend';
import { migrate, defaultState } from '../src/state';
import { weeklyCost, SHOP_TEMPLATE } from '../src/data/shop';
import { PLAN } from '../src/data/plan';
import { addDays } from '../src/util';

const raw = JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8'));
setDB(raw);

const me: Profile = { sex: 'm', age: 30, heightCm: 178, startKg: 103.4, goalKg: 90, activity: 1.55, pace: 0.5 };

describe('targets', () => {
  it('uses Mifflin-St Jeor for resting energy', () => {
    expect(bmr(me, 103.4)).toBeCloseTo(10 * 103.4 + 6.25 * 178 - 5 * 30 + 5, 5);
  });
  it('sets a deficit, 2 g/kg goal protein and balanced macros', () => {
    const t = calcTargets(me);
    expect(t.tdee - t.kcal).toBeGreaterThanOrEqual(540);
    expect(t.tdee - t.kcal).toBeLessThanOrEqual(560);
    expect(t.protein).toBe(180);
    expect(t.protein * 4 + t.carbs * 4 + t.fat * 9).toBeGreaterThan(t.kcal - 20);
    expect(t.protein * 4 + t.carbs * 4 + t.fat * 9).toBeLessThan(t.kcal + 20);
  });
  it('never goes below a safe floor', () => {
    const t = calcTargets({ ...me, sex: 'f', heightCm: 150, startKg: 55, goalKg: 50, age: 60, activity: 1.2, pace: 1 });
    expect(t.kcal).toBe(1200);
  });
  it('custom targets respect the calorie floor', () => {
    const ok = { kcal: 1500, protein: 150, carbs: 120, fat: 50, fibre: 30 };
    expect(checkCustomTargets({ ...ok, kcal: 1000 }, 'm')).toContain('1500');
    expect(checkCustomTargets(ok, 'm')).toBeNull();
    expect(checkCustomTargets({ ...ok, kcal: 1100 }, 'f')).toContain('1200');
    expect(checkCustomTargets({ ...ok, kcal: 1200, protein: 120, carbs: 100 }, 'f')).toBeNull();
    expect(checkCustomTargets({ ...ok, protein: null }, 'm')).not.toBeNull();
    expect(kcalFloor('m')).toBe(1500);
    expect(kcalFloor('f')).toBe(1200);
  });
  it('gives sex- and age-specific micronutrient targets', () => {
    const iron = (p: Pick<Profile, 'sex' | 'age'>) => microTargets(p, 2000).find((m) => m.key === 'iron')!.v;
    expect(iron({ sex: 'f', age: 30 })).toBe(18);
    expect(iron({ sex: 'f', age: 55 })).toBe(8);
    expect(iron({ sex: 'm', age: 30 })).toBe(8);
    expect(microTargets({ sex: 'm', age: 30 }, 2000).find((m) => m.key === 'sodium')!.kind).toBe('max');
  });
});

describe('food database', () => {
  it('loads more than 13,000 foods including Indian dishes', () => {
    expect(raw.f.length).toBeGreaterThan(13000);
    expect(raw.f.filter((f: unknown[]) => f[2] === 'i').length).toBeGreaterThan(800);
  });
  it('maps Australian and Indian words to USDA terms', () => {
    // Each query word becomes its alternatives: the word itself plus its synonyms.
    expect(tokens('Greek yoghurt')).toEqual([['greek'], ['yoghurt', 'yogurt']]);
    expect(tokens('chapati')).toEqual([['chapati', 'roti']]);
    expect(tokens('beef mince')).toEqual([['beef'], ['mince', 'ground']]);
    expect(tokens('eggs')).toEqual([['egg']]);
    expect(tokens('potatoes berries')).toEqual([['potato'], ['berr']]);
  });
  it('ranks sensible first results', () => {
    expect(search('roti')[0].name).toBe('Chapati/Roti');
    expect(search('dal')[0].name).toBe('Dal');
    expect(search('banana')[0].name).toMatch(/^Banana/);
    expect(search('rice')[0].name).toMatch(/^Rice, (white|brown), cooked/);
    expect(search('eggs')[0].name).toMatch(/^Egg, whole/);
    expect(search('tuna')[0].name).toBe('Fish, tuna, canned');
    expect(search('greek yoghurt')[0].name).toMatch(/^Yogurt, Greek, .*plain/);
    expect(['r', 'i']).toContain(search('rajma')[0].src);
    expect(search('chicken breast').slice(0, 5).some((f) => /chicken breast/i.test(f.name))).toBe(true);
  });
  it('finds Indian foods by their everyday names', () => {
    const top = (q: string, n = 10) => search(q).slice(0, n).map((f) => f.name);
    expect(top('dahi').some((n) => /dahi/i.test(n))).toBe(true);
    expect(top('dahi', 15).some((n) => /^Yogurt/.test(n))).toBe(true);
    expect(top('moong').some((n) => /mung|moong/i.test(n))).toBe(true);
    expect(search('toor dal').length).toBeGreaterThan(0);
    expect(search('chole').length).toBeGreaterThan(0);
    expect(search('idli')[0].name).toBe('Idli');
    expect(search('idli')[0].portions[0][0]).toBe('1 idli');
  });
  it('tags Indian dishes as veg, egg or non-veg, and Jain', () => {
    const byName = (n: string) => search(n, [], [], 80).find((f) => f.name === n)!;
    expect(byName('Chicken sandwich').diet).toBe('n');
    expect(byName('Egg sandwich (Ande ka sandwich)').diet).toBe('e');
    expect(byName('Plain dosa').diet).toBe('v');
    expect(byName('Plain dosa').jain).toBe(true);
    expect(byName('Potato parantha/paratha (Aloo ka parantha/paratha)').jain).toBe(false);
  });
  it('defaults to 100 g when a dish has no serving size', () => {
    const noServing = raw.f.find((f: unknown[]) => f[2] === 'i' && (f[4] as unknown[]).length === 0);
    expect(noServing).toBeTruthy();
    expect(defaultGrams(getFood(noServing[0])!)).toBe(100);
  });
  it('puts the user\'s own foods first', () => {
    const mine = { id: 'u-1', name: 'Amul paneer', src: 'u' as const, v: raw.f[0][3], portions: [] };
    expect(search('paneer', [mine])[0].id).toBe('u-1');
  });
  it('scales per-100 g values to any amount', () => {
    const f = search('roti')[0];
    const v = forGrams(f, 40);
    expect(v[I.kcal]).toBeCloseTo((f.v[I.kcal]! * 40) / 100, 0);
    expect(getFood(f.id)).toBe(f);
  });
  it('maps Open Food Facts units (g per 100 g) to the app units', () => {
    const f = fromOFF('123456', { product_name: 'Test', serving_quantity: 30, nutriments: { 'energy-kcal_100g': 400, proteins_100g: 10, sodium_100g: 0.5, 'vitamin-c_100g': 0.01, 'vitamin-d_100g': 0.000005 } })!;
    expect(f.v[I.kcal]).toBe(400);
    expect(f.v[I.sodium]).toBe(500);
    expect(f.v[I.vitC]).toBe(10);
    expect(f.v[I.vitD]).toBe(5);
    expect(f.portions[0][1]).toBe(30);
    expect(fromOFF('1', { nutriments: {} })).toBeNull();
  });
});

describe('meal plan', () => {
  it('has 7 days of 4 meals with full nutrient data', () => {
    expect(PLAN).toHaveLength(7);
    for (const d of PLAN) {
      expect(d).toHaveLength(4);
      for (const m of d) expect(m.v.every((x) => x != null)).toBe(true);
    }
  });
  it('stays high protein', () => {
    for (const d of PLAN) expect(d.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0)).toBeGreaterThan(160);
  });
});

describe('weight trend', () => {
  const start = '2026-10-01';
  const es = wEntries(Object.fromEntries(Array.from({ length: 28 }, (_, i) => [addDays(start, i), 100 - i * (0.5 / 7)])));
  it('averages the last 7 days', () => {
    expect(avg7(es, addDays(start, 6))).toBeCloseTo(100 - 3 * (0.5 / 7), 5);
  });
  it('measures the weekly rate', () => {
    expect(weeklyRate(es)).toBeCloseTo(-0.5, 5);
  });
  it('flags a 3 week stall but not steady loss', () => {
    expect(stalled(es)).toBeNull();
    const flat = wEntries(Object.fromEntries(Array.from({ length: 28 }, (_, i) => [addDays(start, i), 95 + (i % 2) * 0.3])));
    expect(stalled(flat)).not.toBeNull();
  });
});

describe('state', () => {
  it('fills in missing keys from old saves', () => {
    const s = migrate({ weights: { '2026-11-01': 100 } });
    expect(s.weights['2026-11-01']).toBe(100);
    expect(s.prefs.gymDays).toEqual([0, 1, 3, 4]);
    expect(s.shop.items.length).toBe(SHOP_TEMPLATE.length);
  });
  it('starts the shopping list at about $96 a week', () => {
    const total = defaultState().shop.items.reduce((a, i) => a + weeklyCost(i), 0);
    expect(total).toBeGreaterThan(95.5);
    expect(total).toBeLessThan(97);
  });
});
