import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import { INDIAN_BASE_KCAL, INDIAN_PLANS, PLAN, planFactorFor, planFor, prepFor, scalePlanMeal } from '../src/data/plan';
import { getFood, setDB } from '../src/foods';
import { activePlan, logPlanMeal, planDayFor, planFactor, planMeal } from '../src/logic';
import { DIETS, I, dietOf, type Diet, type Profile } from '../src/nutrients';
import { migrate } from '../src/state';

const raw = JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8'));
setDB(raw);

const ALL_DIETS: Diet[] = DIETS.map((d) => d.v);
const NONVEG_RE = /\b(chicken|mutton|lamb|beef|pork|ham|bacon|fish|tuna|salmon|tilapia|catfish|basa|prawn|shrimp|turkey|meat|seafood)\b/i;
const EGG_RE = /\b(egg|eggs|omelet|omelette|anda|ande|mayonnaise)\b/i;
const NOT_JAIN_RE = /\b(onion|garlic|potato|potatoes|carrot|carrots|radish|beetroot|ginger|yam|colocasia|turnip|shallot|mushroom|honey|brinjal|baingan|eggplant|vangi)\b/i;

describe('Indian meal plans', () => {
  it('has 7 days x 4 meals for every diet and every food exists in the database', () => {
    for (const diet of ALL_DIETS) {
      const plan = INDIAN_PLANS[diet];
      expect(plan).toHaveLength(7);
      let indbCount = 0;
      for (const day of plan) {
        expect(day).toHaveLength(4);
        for (const meal of day) {
          expect(meal.name.length).toBeGreaterThan(0);
          expect(meal.items.length).toBeGreaterThan(0);
          expect(meal.v.every((x) => x != null)).toBe(true);
          for (const [id, grams] of meal.items) {
            expect(grams).toBeGreaterThan(0);
            const f = getFood(id);
            expect(f, `Missing food id ${id} in ${diet} meal "${meal.name}"`).not.toBeNull();
            expect(['i', 's', 'f']).toContain(f!.src);
            if (f!.src === 'i') indbCount++;
          }
        }
      }
      expect(indbCount).toBeGreaterThan(20);
    }
  });

  it('keeps veg and jain plans free of non-veg and egg items, and uses only jain-tagged dishes for jain', () => {
    for (const diet of ['veg', 'jain'] as const) {
      for (const day of INDIAN_PLANS[diet]) {
        for (const meal of day) {
          for (const [id] of meal.items) {
            const f = getFood(id)!;
            if (f.src === 'i') {
              expect(f.diet, `${f.name} in ${diet}`).toBe('v');
              if (diet === 'jain') expect(f.jain, `${f.name} must be jain-tagged`).toBe(true);
            }
            expect(NONVEG_RE.test(f.name), `Non-veg item "${f.name}" in ${diet}`).toBe(false);
            expect(EGG_RE.test(f.name), `Egg item "${f.name}" in ${diet}`).toBe(false);
            if (diet === 'jain') {
              expect(NOT_JAIN_RE.test(f.name), `Non-Jain item "${f.name}" in jain`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('keeps the egg plan free of meat and fish while including egg items', () => {
    let eggItems = 0;
    for (const day of INDIAN_PLANS.egg) {
      for (const meal of day) {
        for (const [id] of meal.items) {
          const f = getFood(id)!;
          if (f.src === 'i') expect(f.diet, `${f.name} in egg`).not.toBe('n');
          expect(NONVEG_RE.test(f.name), `Non-veg item "${f.name}" in egg`).toBe(false);
          if (f.diet === 'e' || EGG_RE.test(f.name)) eggItems++;
        }
      }
    }
    expect(eggItems).toBeGreaterThan(7);
  });

  it('keeps every day within 10% of the 2000 kcal base, at least 25% protein and at or under 2300 mg sodium', () => {
    const lo = INDIAN_BASE_KCAL * 0.9;
    const hi = INDIAN_BASE_KCAL * 1.1;
    for (const diet of ALL_DIETS) {
      for (const [di, day] of INDIAN_PLANS[diet].entries()) {
        const kcal = day.reduce((a, m) => a + (m.v[I.kcal] ?? 0), 0);
        const protein = day.reduce((a, m) => a + (m.v[I.protein] ?? 0), 0);
        const sodium = day.reduce((a, m) => a + (m.v[I.sodium] ?? 0), 0);
        expect(kcal, `${diet} day ${di + 1} kcal`).toBeGreaterThanOrEqual(lo);
        expect(kcal, `${diet} day ${di + 1} kcal`).toBeLessThanOrEqual(hi);
        expect((protein * 4) / kcal, `${diet} day ${di + 1} protein share`).toBeGreaterThanOrEqual(0.25);
        expect(sodium, `${diet} day ${di + 1} sodium`).toBeLessThanOrEqual(2300);
      }
    }
  });

  it('uses whey at most twice a week, uses real paneer and whole-milk Greek yogurt, and tags brinjal as non-Jain', () => {
    for (const diet of ALL_DIETS) {
      let wheyUses = 0;
      for (const day of INDIAN_PLANS[diet]) {
        for (const meal of day) {
          for (const [id] of meal.items) {
            const f = getFood(id)!;
            if (/whey/i.test(f.name)) wheyUses++;
            expect(f.name).not.toBe('Cheese, cottage, lowfat, low sodium');
            expect(f.name).not.toBe('Yogurt, Greek, nonfat milk, plain');
          }
        }
      }
      expect(wheyUses, `${diet} whey uses`).toBeLessThanOrEqual(2);
    }
    expect(getFood('i-ASC187')?.jain).toBe(false);
    expect(getFood('i-BFP132')?.jain).toBe(false);
  });

  it('scales every item gram amount, displayed grams and nutrients by a factor', () => {
    const base = INDIAN_PLANS.veg[0][1];
    const factor = 0.75;
    const scaled = scalePlanMeal(base, factor);
    expect(scaled.items).toHaveLength(base.items.length);
    for (let i = 0; i < base.items.length; i++) {
      expect(scaled.items[i][0]).toBe(base.items[i][0]);
      expect(scaled.items[i][1]).toBe(Math.round(base.items[i][1] * factor));
    }
    expect(scaled.v[I.kcal]).toBeCloseTo((base.v[I.kcal] ?? 0) * factor, 5);
    expect(scaled.v[I.protein]).toBeCloseTo((base.v[I.protein] ?? 0) * factor, 5);
    const shownGrams = [...scaled.text.matchAll(/(\d+)\s*g\b/g)].map((m) => Number(m[1]));
    expect(shownGrams).toEqual(scaled.items.map((x) => x[1]));

    // logPlanMeal uses the factor argument and stores scaled grams and nutrients.
    const s = migrate(null);
    s.profile = { sex: 'm', age: 30, heightCm: 175, startKg: 85, goalKg: 75, activity: 1.375, pace: 0.5, diet: 'veg' };
    s.targets = { kcal: 1600, protein: 140, carbs: 160, fat: 45, fibre: 30 };
    setState(s);
    const entry = logPlanMeal('2026-11-24', 'l', 0, 1, factor);
    expect(entry.g).toBe(scaled.items.reduce((a, x) => a + x[1], 0));
    expect(entry.v[I.kcal]).toBeCloseTo((base.v[I.kcal] ?? 0) * factor, 5);
    expect(entry.v[I.protein]).toBeCloseTo((base.v[I.protein] ?? 0) * factor, 5);

    // Scaling a whole Indian day hits the user's daily calorie target.
    const dayF = planFactor(0, s);
    const dayScaledKcal = INDIAN_PLANS.veg[0].reduce((a, m) => a + (scalePlanMeal(m, dayF).v[I.kcal] ?? 0), 0);
    expect(dayScaledKcal).toBeCloseTo(1600, 1);
  });

  it('selects the matching diet plan for INR users and keeps the Adelaide plan unchanged for AUD saves', () => {
    for (const diet of ALL_DIETS) {
      expect(planFor(diet, 'INR')).toBe(INDIAN_PLANS[diet]);
      expect(planFor(diet, 'AUD')).toBe(PLAN);
    }
    expect(planFactorFor(PLAN[0], 1600, 'AUD')).toBe(1);
    expect(prepFor('jain', 'INR').join(' ')).not.toMatch(NONVEG_RE);
    expect(prepFor('jain', 'INR').join(' ')).not.toMatch(EGG_RE);
    expect(prepFor('veg', 'INR').join(' ')).not.toMatch(NONVEG_RE);
  });

  it('loads an old save without a diet and still shows a plan', () => {
    const oldProfile: Profile = { sex: 'm', age: 30, heightCm: 178, startKg: 103.4, goalKg: 90, activity: 1.55, pace: 0.5 };
    // Pre-v3 Adelaide save (no diet, no currency) keeps AUD and the Adelaide plan.
    const oldAud = migrate({ profile: oldProfile, weights: { '2026-11-01': 100 } });
    expect(oldAud.profile!.diet).toBeUndefined();
    expect(dietOf(oldAud.profile!)).toBe('nonveg');
    expect(oldAud.prefs.currency).toBe('AUD');
    expect(activePlan(oldAud)).toBe(PLAN);
    expect(planFactor(0, oldAud)).toBe(1);
    const audMeal = planMeal('2026-11-24', 0, oldAud);
    expect(audMeal.name).toBe(PLAN[planDayFor('2026-11-24')][0].name);
    expect(audMeal.v[I.kcal]).toBeGreaterThan(0);

    // An INR save missing diet falls back to non-veg Indian plan and scales to targets.
    const oldInr = migrate({
      profile: oldProfile,
      targets: { kcal: 1800, protein: 150, carbs: 180, fat: 50, fibre: 30 },
      prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: 'INR' },
    });
    expect(activePlan(oldInr)).toBe(INDIAN_PLANS.nonveg);
    const inrMeal = planMeal('2026-11-24', 0, oldInr);
    expect(inrMeal.name).toBe(INDIAN_PLANS.nonveg[planDayFor('2026-11-24')][0].name);
    expect(inrMeal.v[I.kcal]).toBeGreaterThan(0);
  });
});
