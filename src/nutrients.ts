// Nutrient keys match the column order in public/foods.json (see scripts/build_foods.py).
export const NKEYS = [
  'kcal', 'protein', 'carbs', 'fat', 'satfat', 'sugar', 'fibre', 'sodium', 'potassium', 'calcium',
  'iron', 'magnesium', 'zinc', 'phosphorus', 'selenium', 'vitA', 'vitC', 'vitD', 'vitE', 'vitK',
  'thiamin', 'riboflavin', 'niacin', 'vitB6', 'folate', 'vitB12', 'cholesterol', 'epa', 'dha',
] as const;
export type NKey = (typeof NKEYS)[number];
/** Values for one amount of food, in NKEYS order. null = no data. */
export type NVec = (number | null)[];
export const I = Object.fromEntries(NKEYS.map((k, i) => [k, i])) as Record<NKey, number>;

export const META: Record<NKey | 'omega3', { label: string; unit: string }> = {
  kcal: { label: 'Energy', unit: 'kcal' }, protein: { label: 'Protein', unit: 'g' }, carbs: { label: 'Carbs', unit: 'g' },
  fat: { label: 'Fat', unit: 'g' }, satfat: { label: 'Saturated fat', unit: 'g' }, sugar: { label: 'Sugars', unit: 'g' },
  fibre: { label: 'Fibre', unit: 'g' }, sodium: { label: 'Sodium', unit: 'mg' }, potassium: { label: 'Potassium', unit: 'mg' },
  calcium: { label: 'Calcium', unit: 'mg' }, iron: { label: 'Iron', unit: 'mg' }, magnesium: { label: 'Magnesium', unit: 'mg' },
  zinc: { label: 'Zinc', unit: 'mg' }, phosphorus: { label: 'Phosphorus', unit: 'mg' }, selenium: { label: 'Selenium', unit: 'µg' },
  vitA: { label: 'Vitamin A', unit: 'µg' }, vitC: { label: 'Vitamin C', unit: 'mg' }, vitD: { label: 'Vitamin D', unit: 'µg' },
  vitE: { label: 'Vitamin E', unit: 'mg' }, vitK: { label: 'Vitamin K', unit: 'µg' }, thiamin: { label: 'Thiamin (B1)', unit: 'mg' },
  riboflavin: { label: 'Riboflavin (B2)', unit: 'mg' }, niacin: { label: 'Niacin (B3)', unit: 'mg' }, vitB6: { label: 'Vitamin B6', unit: 'mg' },
  folate: { label: 'Folate', unit: 'µg' }, vitB12: { label: 'Vitamin B12', unit: 'µg' }, cholesterol: { label: 'Cholesterol', unit: 'mg' },
  epa: { label: 'EPA', unit: 'g' }, dha: { label: 'DHA', unit: 'g' }, omega3: { label: 'Omega-3 (EPA + DHA)', unit: 'mg' },
};

export const zero = (): NVec => NKEYS.map(() => 0);
export function add(a: NVec, b: NVec): NVec {
  return a.map((x, i) => (x == null && b[i] == null ? null : (x ?? 0) + (b[i] ?? 0)));
}
export function scale(v: NVec, f: number): NVec {
  return v.map((x) => (x == null ? null : x * f));
}
export const val = (v: NVec, k: NKey) => v[I[k]] ?? 0;
export const omega3mg = (v: NVec) => (val(v, 'epa') + val(v, 'dha')) * 1000;

export type Sex = 'm' | 'f';
export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  startKg: number;
  goalKg: number;
  activity: number; // multiplier
  pace: number; // kg per week
}

export const ACTIVITY = [
  { v: 1.2, label: 'Mostly sitting', hint: 'Desk job, little exercise' },
  { v: 1.375, label: 'Lightly active', hint: '1 to 3 workouts a week' },
  { v: 1.55, label: 'Active', hint: '3 to 5 workouts a week or on your feet' },
  { v: 1.725, label: 'Very active', hint: '6 to 7 hard sessions a week' },
];
export const PACES = [0.25, 0.5, 0.75, 1];

/** Mifflin-St Jeor resting energy */
export const bmr = (p: Pick<Profile, 'sex' | 'age' | 'heightCm'>, kg: number) =>
  10 * kg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161);

export interface Targets { kcal: number; protein: number; carbs: number; fat: number; fibre: number; custom?: boolean }

/** Daily targets for steady fat loss: ~7,700 kcal per kg, protein 2 g per kg of goal weight, fat 25% of energy. */
/** Lowest daily energy the app will ever suggest or accept, for safety. */
export const kcalFloor = (sex: Sex) => (sex === 'm' ? 1500 : 1200);

type MaybeTargets = Record<'kcal' | 'protein' | 'carbs' | 'fat' | 'fibre', number | null>;
/** Validates targets typed in by the user. Returns a message to show, or null when they are fine. */
export function checkCustomTargets(t: MaybeTargets, sex: Sex): string | null {
  const ranges: [keyof MaybeTargets, string, number, number][] = [
    ['kcal', 'Calories', kcalFloor(sex), 6000],
    ['protein', 'Protein', 30, 400],
    ['carbs', 'Carbs', 0, 900],
    ['fat', 'Fat', 20, 300],
    ['fibre', 'Fibre', 10, 80],
  ];
  for (const [k, label, lo, hi] of ranges) {
    const v = t[k];
    if (v == null || !Number.isFinite(v)) return `Enter a number for ${label.toLowerCase()}`;
    if (v < lo || v > hi) {
      return k === 'kcal' && v < lo
        ? `For safety, calories can't go below ${lo} kcal a day`
        : `${label} must be between ${lo} and ${hi}`;
    }
  }
  return null;
}

export function calcTargets(p: Profile, kg = p.startKg): Targets & { bmr: number; tdee: number } {
  const b = bmr(p, kg);
  const tdee = b * p.activity;
  const floor = kcalFloor(p.sex);
  const kcal = Math.max(floor, Math.round((tdee - (p.pace * 7700) / 7) / 10) * 10);
  const protein = Math.round(Math.min(2 * p.goalKg, 2.2 * kg));
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, fibre: p.sex === 'm' ? 30 : 25, bmr: Math.round(b), tdee: Math.round(tdee) };
}

export interface MicroTarget { key: NKey | 'omega3'; v: number; kind: 'min' | 'max' | 'info' }

/**
 * Australian and New Zealand Nutrient Reference Values (NHMRC): RDI where set, otherwise AI.
 * Sodium uses the suggested dietary target as a ceiling; saturated fat is capped at 10% of energy.
 */
export function microTargets(p: Pick<Profile, 'sex' | 'age'>, kcal: number): MicroTarget[] {
  const m = p.sex === 'm';
  const a = p.age;
  const old = a >= 51;
  const t: [NKey | 'omega3', number, MicroTarget['kind']][] = [
    ['fibre', m ? 30 : 25, 'min'],
    ['potassium', m ? 3800 : 2800, 'min'],
    ['calcium', (m && a > 70) || (!m && old) ? 1300 : 1000, 'min'],
    ['iron', !m && !old ? 18 : 8, 'min'],
    ['magnesium', m ? (a < 31 ? 400 : 420) : a < 31 ? 310 : 320, 'min'],
    ['zinc', m ? 14 : 8, 'min'],
    ['phosphorus', 1000, 'min'],
    ['selenium', m ? 70 : 60, 'min'],
    ['vitA', m ? 900 : 700, 'min'],
    ['vitC', 45, 'min'],
    ['vitD', a > 70 ? 15 : old ? 10 : 5, 'min'],
    ['vitE', m ? 10 : 7, 'min'],
    ['vitK', m ? 70 : 60, 'min'],
    ['thiamin', m ? 1.2 : 1.1, 'min'],
    ['riboflavin', m ? (a > 70 ? 1.6 : 1.3) : a > 70 ? 1.3 : 1.1, 'min'],
    ['niacin', m ? 16 : 14, 'min'],
    ['vitB6', old ? (m ? 1.7 : 1.5) : 1.3, 'min'],
    ['folate', 400, 'min'],
    ['vitB12', 2.4, 'min'],
    ['omega3', m ? 160 : 90, 'min'],
    ['sodium', 2000, 'max'],
    ['satfat', Math.round((kcal * 0.1) / 9), 'max'],
    ['sugar', 0, 'info'],
    ['cholesterol', 0, 'info'],
  ];
  return t.map(([key, v, kind]) => ({ key, v, kind }));
}

export function microAmount(v: NVec, key: NKey | 'omega3') {
  return key === 'omega3' ? omega3mg(v) : val(v, key);
}

export function fmtAmount(x: number, unit: string) {
  if (x === 0) return '0';
  if (unit === 'kcal' || (unit === 'mg' && x >= 100)) return Math.round(x).toLocaleString('en-AU');
  if (x >= 100) return Math.round(x).toString();
  if (x >= 10) return x.toFixed(0);
  if (x >= 1) return x.toFixed(1);
  return x.toFixed(2);
}
