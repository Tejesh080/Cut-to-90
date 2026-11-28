// Plate maths for barbell lifts: which plates go on each side for a weight, with a 20 kg bar and the plates most
// gyms have.

export const BAR = 20;
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
/** Barbell lifts in the built-in exercises whose names don't say "barbell". */
const BARBELL_KEYS = new Set(['squat', 'rdl', 'deadlift']);

/** Whether an exercise is done with a barbell, from its key or its name. */
export const isBarbell = (key: string, name: string) => BARBELL_KEYS.has(key) || /\bbarbell\b/i.test(name);

/** Plates for each side, biggest first, and any weight per side they can't make. Null below the bar. */
export function plates(total: number, bar = BAR): { side: number[]; left: number } | null {
  if (!(total >= bar)) return null;
  let rest = Math.round(((total - bar) / 2) * 100) / 100;
  const side: number[] = [];
  for (const p of PLATES)
    while (rest >= p - 1e-9) {
      side.push(p);
      rest = Math.round((rest - p) * 100) / 100;
    }
  return { side, left: Math.round(rest * 2 * 100) / 100 };
}

const kg = (n: number) => String(n);

/** The line under a barbell exercise: "Each side: 25 + 15 on a 20 kg bar". */
export function plateText(total: number, bar = BAR): string {
  const p = plates(total, bar);
  if (!p) return `Less than the ${bar} kg bar`;
  if (!p.side.length && !p.left) return 'Just the bar';
  const each = p.side.length ? `Each side: ${p.side.map(kg).join(' + ')} on a ${bar} kg bar` : 'Just the bar';
  return p.left ? `${each}, plus ${kg(p.left)} kg the plates can't make` : each;
}
