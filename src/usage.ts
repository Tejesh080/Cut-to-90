import { defaultGrams, type Food } from './foods';

// How each food has been used: how often, how much last time and when. This is what lets the log sheet open
// on the foods a person actually eats, at the amount they actually eat.

/** [times logged, grams last time, when last logged] by food id. */
export type Used = Record<string, [number, number, number]>;

const MOST = 6;
const KEEP = 400;

/** Records one more use of a food. Old, rarely used foods are dropped once the list grows long. */
export function noteUse(used: Used, id: Food['id'], grams: number, now = Date.now()) {
  const k = String(id);
  used[k] = [(used[k]?.[0] ?? 0) + 1, grams, now];
  const keys = Object.keys(used);
  if (keys.length > KEEP) {
    keys.sort((a, b) => used[a][2] - used[b][2]);
    for (const old of keys.slice(0, keys.length - KEEP)) delete used[old];
  }
}

/** The amount to offer for a food: what was eaten last time, or its usual portion if it was never logged. */
export function lastGrams(used: Used, f: Food): number {
  return used[String(f.id)]?.[1] ?? defaultGrams(f);
}

/** Whether a food has been logged before, so the row can say the amount is the one from last time. */
export const usedBefore = (used: Used, f: Food) => !!used[String(f.id)];

/**
 * What the log sheet opens on, before anything is typed: the foods logged at least twice, most used first,
 * then everything else from recent foods and the person's own foods in the order given.
 */
export function quickList(recent: Food[], mine: Food[], used: Used): { most: Food[]; rest: Food[] } {
  const seen = new Set<string>();
  const all = [...recent, ...mine].filter((f) => {
    const k = String(f.id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const n = (f: Food) => used[String(f.id)]?.[0] ?? 0;
  const t = (f: Food) => used[String(f.id)]?.[2] ?? 0;
  const most = all
    .filter((f) => n(f) >= 2)
    .sort((a, b) => n(b) - n(a) || t(b) - t(a))
    .slice(0, MOST);
  const top = new Set(most.map((f) => String(f.id)));
  return { most, rest: all.filter((f) => !top.has(String(f.id))) };
}

/**
 * The quick list, worked out once and then kept. Logging a food changes how often it was used, which would
 * re-sort "Most used" and move rows under the finger; the log sheet takes the list when it opens and keeps
 * that order until it is opened again.
 */
export function frozenQuickList() {
  let kept: { most: Food[]; rest: Food[] } | null = null;
  return {
    get: (recent: Food[], mine: Food[], used: Used) => (kept ??= quickList(recent, mine, used)),
    reset: () => {
      kept = null;
    },
  };
}
