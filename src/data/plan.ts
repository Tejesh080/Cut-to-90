import raw from './plan.json';
import type { NVec } from '../nutrients';

export interface PlanMeal { name: string; text: string; items: [number, number][]; v: NVec }

/** 7 days (Monday first) x 4 meals (breakfast, lunch, snack, dinner), nutrients computed from USDA data. */
export const PLAN = raw.days as unknown as PlanMeal[][];

export const PREP = [
  'Tray-bake 1.05 kg chicken breast with spices and lemon. It covers every lunch plus Tuesday and Saturday breakfast.',
  'Simmer 350 g dry red lentils for 15 minutes, about 900 g cooked dal for the week.',
  'Shred carrots and chop baby cos into one airtight tub lined with paper towel. Stays crisp for 5+ days.',
  'Cook basa and veg on the day, straight from the freezer, so nothing goes to waste.',
];
