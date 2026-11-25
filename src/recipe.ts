// Home recipes: ingredients by weight, turned into a food of the user's own with values per 100 g and a
// serving size, so a family dal or sabzi can be logged in one tap.
import { forGrams, type Food } from './foods';
import { NKEYS, add, zero, type NKey, type NVec } from './nutrients';
import { sig } from './util';

export interface RecipeItem { f: Food; g: number }

export function recipeIssue(name: string, items: RecipeItem[], servings: number, cooked: number | null): string | null {
  if (!name.trim()) return 'Give the recipe a name';
  if (!items.length) return 'Add at least one ingredient';
  const bad = items.find((i) => !(i.g > 0));
  if (bad) return `Enter grams for ${bad.f.name}`;
  if (!(servings >= 1 && servings <= 50)) return 'Servings must be between 1 and 50';
  if (cooked != null && !(cooked > 0)) return 'Cooked weight must be more than 0 g';
  return null;
}

/** Strictest diet mark across the ingredients; none when any ingredient has no mark. */
function dietOf(items: RecipeItem[]): Pick<Food, 'diet' | 'jain'> {
  const ds = items.map((i) => i.f.diet);
  const jain = items.every((i) => i.f.jain === true);
  if (ds.includes('n')) return { diet: 'n', jain: false };
  if (ds.some((d) => d == null)) return { jain: false };
  return { diet: ds.includes('e') ? 'e' : 'v', jain };
}

/**
 * The recipe as a food. Values are per 100 g of the cooked dish when its weight is given, else of the raw total.
 * Every known value is kept; nutrients that some ingredients have no data for are listed in x (at least).
 */
export function buildRecipe(id: string, name: string, items: RecipeItem[], servings: number, cooked: number | null): Food {
  const total = items.reduce<NVec>((a, i) => add(a, forGrams(i.f, i.g)), zero().map(() => null));
  const raw = items.reduce((a, i) => a + i.g, 0);
  const weight = cooked && cooked > 0 ? cooked : raw;
  const v: NVec = total.map((x) => (x == null ? null : sig((x / weight) * 100)));
  const x = NKEYS.filter((_, k) => v[k] != null && items.some((i) => i.f.v[k] == null)) as NKey[];
  return {
    id,
    name: name.trim(),
    src: 'u',
    v,
    portions: [['1 serving', Math.round(weight / servings)]],
    ...dietOf(items),
    ...(x.length ? { x } : {}),
    recipe: { items: items.map((i) => ({ f: snapshot(i.f), g: i.g })), servings, cooked: cooked && cooked > 0 ? cooked : null },
  };
}

/** Just enough of an ingredient to rebuild the recipe: no nested recipe, at most 4 portions. */
function snapshot(f: Food): Food {
  const s: Food = { id: f.id, name: f.name, src: f.src, v: f.v, portions: f.portions.slice(0, 4) };
  if (f.brand) s.brand = f.brand;
  if (f.diet) s.diet = f.diet;
  if (f.jain) s.jain = true;
  return s;
}

/** Nutrients in one serving of a recipe. */
export const recipeServing = (r: Food) => forGrams(r, r.portions[0]?.[1] ?? 100);
