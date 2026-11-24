import raw from './plan.json';
import { scale, val, type Diet, type NVec } from '../nutrients';
import { sum, type Currency } from '../util';

export interface PlanMeal { name: string; text: string; items: [number | string, number][]; v: NVec }

/** Legacy Adelaide starter plan (7 days, Monday first x 4 meals), kept for AUD saves. */
export const PLAN = raw.days as unknown as PlanMeal[][];

/** Base daily calories for the Indian meal plans before scaling to a user's target. */
export const INDIAN_BASE_KCAL = 2000;

/** Four Indian 7-day x 4-meal plans (~2000 kcal/day base), one per diet. */
export const INDIAN_PLANS = raw.plans as unknown as Record<Diet, PlanMeal[][]>;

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

function scaleText(text: string, factor: number): string {
  return text.replace(/(\d+(?:\.\d+)?)\s*(g|ml)\b/g, (_m, n, u) => `${Math.max(1, Math.round(Number(n) * factor))} ${u}`);
}

/** Return a copy of a planned meal with every item's grams, nutrients and shown text scaled by factor. */
export function scalePlanMeal(m: PlanMeal, factor: number): PlanMeal {
  if (Math.abs(factor - 1) < 1e-6) return m;
  return {
    ...m,
    text: scaleText(m.text, factor),
    items: m.items.map(([id, g]): [number | string, number] => [id, Math.max(1, Math.round(g * factor))]),
    v: scale(m.v, factor),
  };
}

export const PREP = [
  'Tray-bake 1.05 kg chicken breast with spices and lemon. It covers every lunch plus Tuesday and Saturday breakfast.',
  'Simmer 350 g dry red lentils for 15 minutes, about 900 g cooked dal for the week.',
  'Shred carrots and chop baby cos into one airtight tub lined with paper towel. Stays crisp for 5+ days.',
  'Cook basa and veg on the day, straight from the freezer, so nothing goes to waste.',
];

export const INDIAN_PREP: Record<Diet, string[]> = {
  veg: [
    'Set a batch of toned-milk dahi and strain half overnight in a clean cloth for thick hung curd.',
    'Soak and pressure-cook rajma or chole in one batch so weekday lunches take 10 minutes.',
    'Keep dry soya chunks, roasted soya and low-fat paneer stocked for quick high-protein meals.',
    'Wash and chop palak, bhindi and salad cucumber into airtight boxes for the week.',
  ],
  egg: [
    'Boil a dozen eggs on Sunday and keep them in the fridge for fast breakfasts and snacks.',
    'Set toned-milk dahi and strain a batch overnight for high-protein hung curd.',
    'Pressure-cook one batch of rajma or chole and keep soya chunks on hand for busy weeknights.',
    'Wash and chop palak, cabbage and salad veg into airtight boxes for the week.',
  ],
  nonveg: [
    'Marinate chicken breast in curd, turmeric, chilli and lemon so tandoori or pan-grilled portions cook in 10 minutes.',
    'Boil a dozen eggs on Sunday for quick weekday breakfasts and snacks.',
    'Set toned-milk dahi and strain a batch overnight for hung curd and raita.',
    'Cook fish fresh on the day and keep chopped cucumber, tomato and greens ready in the fridge.',
  ],
  jain: [
    'Set toned-milk dahi and strain half overnight in a clean cloth for thick hung curd.',
    'Soak and sprout whole moong, and pressure-cook a batch of chickpeas for the week.',
    'Keep dry soya chunks, roasted soya, firm tofu and low-fat paneer stocked for quick protein.',
    'Wash and prep bhindi, lauki, spinach and cucumber into airtight boxes for weekday cooking.',
  ],
};

export function prepFor(diet: Diet, currency: Currency = 'INR'): string[] {
  return currency === 'AUD' ? PREP : INDIAN_PREP[diet];
}
