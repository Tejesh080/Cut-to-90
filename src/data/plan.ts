import raw from './plan.json';
import { scale, val, type Diet, type NVec } from '../nutrients';
import { sum, type Currency } from '../util';

export interface PlanMeal { name: string; text: string; items: [number | string, number][]; v: NVec }
export interface PlanFood {
  l: string;
  v: NVec;
  u?: [number, string, string];
  s?: 1;
  r?: 'rice' | 'dal' | 'roti';
}

/** Legacy Adelaide starter plan (7 days, Monday first x 4 meals), kept for AUD saves. */
export const PLAN = raw.days as unknown as PlanMeal[][];

/** Base daily calories for the Indian meal plans before scaling to a user's target. */
export const INDIAN_BASE_KCAL = 2000;

/** Four Indian 7-day x 4-meal plans (~2000 kcal/day base), one per diet. */
export const INDIAN_PLANS = raw.plans as unknown as Record<Diet, PlanMeal[][]>;

/** Per-100 g nutrient vectors and serving metadata for every food used in the Indian plans. */
export const PLAN_FOODS = (raw as unknown as { foods?: Record<string, PlanFood> }).foods ?? {};

const NUTRIENT_COUNT = raw.n.length;

/** Pick the 7-day plan for the user's diet and currency. AUD saves keep the Adelaide plan. */
export function planFor(diet: Diet, currency: Currency = 'INR'): PlanMeal[][] {
  return currency === 'AUD' ? PLAN : INDIAN_PLANS[diet];
}

/** Calorie scale factor for one day of a plan (always 1 for legacy AUD saves). */
export function planFactorFor(dayMeals: PlanMeal[], targetKcal: number, currency: Currency = 'INR'): number {
  if (currency === 'AUD') return 1;
  const dayKcal = sum(dayMeals, (m) => val(m.v, 'kcal'));
  return dayKcal > 0 ? targetKcal / dayKcal : 1;
}

/** Round a scaled item gram amount to a practical serving (whole countable unit or nearest 10 g). */
export function roundItemGrams(id: number | string, rawGrams: number): number {
  const f = PLAN_FOODS[String(id)];
  if (!f) return Math.max(1, Math.round(rawGrams));
  if (f.u) {
    const unitG = f.u[0];
    return Math.max(1, Math.round(rawGrams / unitG)) * unitG;
  }
  return Math.max(10, Math.round(rawGrams / 10) * 10);
}

/** Recalculate exact nutrients for a list of Indian plan items from per-100 g values. */
export function mealNutrients(items: [number | string, number][]): NVec {
  const tot = new Array<number>(NUTRIENT_COUNT).fill(0);
  for (const [id, g] of items) {
    const f = PLAN_FOODS[String(id)];
    if (!f) continue;
    for (let j = 0; j < NUTRIENT_COUNT; j++) tot[j] += ((f.v[j] ?? 0) * g) / 100;
  }
  return tot.map((x) => (x === 0 ? 0 : Number(x.toPrecision(4))));
}

/** Format a meal description from rounded items, showing counts for countable foods. */
export function formatMealText(items: [number | string, number][]): string {
  const pieces = items.map(([id, g]) => {
    const f = PLAN_FOODS[String(id)];
    if (!f) return `${g} g`;
    let piece: string;
    if (f.u) {
      const [unitG, sing, plur] = f.u;
      const count = Math.max(1, Math.round(g / unitG));
      piece = `${count} ${count === 1 ? sing : plur} (${g} g)`;
    } else {
      piece = `${f.l} ${g} g`;
    }
    if (f.s) piece += ' (salt to taste)';
    return piece;
  });
  if (pieces.length && pieces[0].length) {
    pieces[0] = pieces[0][0].toUpperCase() + pieces[0].slice(1);
  }
  return pieces.join(', ');
}

function hasPlanFoods(m: PlanMeal): boolean {
  return m.items.length > 0 && m.items.every(([id]) => Boolean(PLAN_FOODS[String(id)]));
}

function scaleLegacyText(text: string, factor: number): string {
  return text.replace(/(\d+(?:\.\d+)?)\s*(g|ml)\b/g, (_m, n, u) => `${Math.max(1, Math.round(Number(n) * factor))} ${u}`);
}

/**
 * Scale a planned meal by factor, rounding Indian plan items to practical servings
 * (whole rotis, eggs, egg whites, whole fruit; nearest 10 g for dal, curd, rice and sabzi)
 * and recalculating nutrients from the rounded grams.
 */
export function scalePlanMeal(m: PlanMeal, factor: number): PlanMeal {
  if (!hasPlanFoods(m)) {
    if (Math.abs(factor - 1) < 1e-6) return m;
    return {
      ...m,
      text: scaleLegacyText(m.text, factor),
      items: m.items.map(([id, g]): [number | string, number] => [id, Math.max(1, Math.round(g * factor))]),
      v: scale(m.v, factor),
    };
  }
  const items = m.items.map(([id, g]): [number | string, number] => [id, roundItemGrams(id, g * factor)]);
  return {
    name: m.name,
    text: formatMealText(items),
    items,
    v: mealNutrients(items),
  };
}

/**
 * Scale a full day of meals to targetKcal with practical servings, recalculated nutrients,
 * and rice/dal/roti adjustments so the day total stays within 5% of targetKcal.
 * Legacy AUD saves are returned unchanged.
 */
export function scalePlanDay(dayMeals: PlanMeal[], targetKcal: number, currency: Currency = 'INR'): PlanMeal[] {
  if (currency === 'AUD' || !dayMeals.every(hasPlanFoods)) return dayMeals;
  const factor = planFactorFor(dayMeals, targetKcal, currency);
  const work = dayMeals.map((m) =>
    m.items.map(([id, g]): [number | string, number] => [id, roundItemGrams(id, g * factor)]),
  );
  const ideal = dayMeals.map((m) => m.items.map(([, g]) => g * factor));

  const dayKcal = () => {
    let total = 0;
    for (const items of work) {
      for (const [id, g] of items) total += ((PLAN_FOODS[String(id)].v[0] ?? 0) * g) / 100;
    }
    return total;
  };

  const adjustPool = (allowAnyWeighed: boolean, tolerance: number) => {
    for (let stepIdx = 0; stepIdx < 60; stepIdx++) {
      const cur = dayKcal();
      const diff = targetKcal - cur;
      if (Math.abs(diff) <= tolerance) break;
      const dir = diff > 0 ? 1 : -1;
      const curErr = Math.abs(diff);

      let best: { mi: number; ii: number; nextG: number; score: number } | null = null;
      for (let mi = 0; mi < work.length; mi++) {
        for (let ii = 0; ii < work[mi].length; ii++) {
          const [id, g] = work[mi][ii];
          const f = PLAN_FOODS[String(id)];
          const isStaple = f.r === 'rice' || f.r === 'dal' || f.r === 'roti';
          if (!allowAnyWeighed && !isStaple) continue;
          if (allowAnyWeighed && f.u) continue;
          const step = f.u ? f.u[0] : 10;
          const dk = ((f.v[0] ?? 0) * step) / 100;
          if (dk <= 0) continue;
          const minG = f.u ? f.u[0] : f.r === 'rice' ? 50 : f.r === 'dal' ? 60 : 10;
          const maxG = Math.max(Math.round((ideal[mi][ii] * 2.2) / step) * step, minG * 3);
          const nextG = g + dir * step;
          if (nextG < minG || nextG > maxG) continue;
          const nextErr = Math.abs(targetKcal - (cur + dir * dk));
          if (nextErr >= curErr - 0.1) continue;
          const drift = Math.abs(nextG - ideal[mi][ii]) / Math.max(ideal[mi][ii], step);
          // Prefer moves that reduce error sharply while spreading adjustments across rice, dal and roti.
          const roleBias = f.r === 'rice' ? 0 : f.r === 'dal' ? 1 : f.r === 'roti' ? 2 : 5;
          const score = nextErr + drift * 25 + roleBias * 3;
          if (!best || score < best.score) best = { mi, ii, nextG, score };
        }
      }
      if (!best) break;
      work[best.mi][best.ii][1] = best.nextG;
    }
  };

  // First balance using only rice, dal and roti (aiming within 2.5%, well inside the 5% band).
  adjustPool(false, targetKcal * 0.025);
  // Fallback only if extreme calorie targets exhaust rice/dal/roti bounds.
  if (Math.abs(dayKcal() - targetKcal) > targetKcal * 0.05) {
    adjustPool(true, targetKcal * 0.04);
  }

  return dayMeals.map((m, mi) => ({
    name: m.name,
    text: formatMealText(work[mi]),
    items: work[mi],
    v: mealNutrients(work[mi]),
  }));
}

export const PREP = [
  'Tray-bake 1.05 kg chicken breast with spices and lemon. It covers every lunch plus Tuesday and Saturday breakfast.',
  'Simmer 350 g dry red lentils for 15 minutes, about 900 g cooked dal for the week.',
  'Shred carrots and chop baby cos into one airtight tub lined with paper towel. Stays crisp for 5+ days.',
  'Cook basa and veg on the day, straight from the freezer, so nothing goes to waste.',
];

export const INDIAN_PREP: Record<Diet, string[]> = {
  veg: [
    'Set a batch of curd and strain half overnight in a clean cloth for thick hung curd.',
    'Soak and pressure-cook rajma or chole in one batch so weekday lunches take 10 minutes.',
    'Keep dry soya chunks, roasted soya, firm tofu and paneer stocked for quick high-protein meals.',
    'Wash and chop palak, bhindi and salad cucumber into airtight boxes for the week.',
  ],
  egg: [
    'Boil a dozen eggs on Sunday and keep them in the fridge for fast breakfasts and snacks.',
    'Set curd and strain a batch overnight for thick hung curd.',
    'Pressure-cook one batch of rajma or chole and keep soya chunks on hand for busy weeknights.',
    'Wash and chop palak, cabbage and salad veg into airtight boxes for the week.',
  ],
  nonveg: [
    'Marinate chicken breast in curd, turmeric, chilli and lemon so tandoori or pan-grilled portions cook in 10 minutes.',
    'Boil a dozen eggs on Sunday for quick weekday breakfasts and snacks.',
    'Set curd and strain a batch overnight for hung curd and raita.',
    'Cook fish fresh on the day and keep chopped cucumber, tomato and greens ready in the fridge.',
  ],
  jain: [
    'Set curd and strain half overnight in a clean cloth for thick hung curd.',
    'Soak and sprout whole moong, and pressure-cook a batch of chickpeas for the week.',
    'Keep dry soya chunks, roasted soya, firm tofu and paneer stocked for quick protein.',
    'Wash and prep bhindi, lauki, spinach and cucumber into airtight boxes for weekday cooking.',
  ],
};

export function prepFor(diet: Diet, currency: Currency = 'INR'): string[] {
  return currency === 'AUD' ? PREP : INDIAN_PREP[diet];
}
