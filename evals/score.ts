// Scoring for the AI test set (evals/ai.eval.ts): whether one answer is close enough to the known right one, and
// whether a pull request may go in.

/** What the app showed for a case: totals of every item, and whether the numbers were read from a label. */
export interface Got {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Milligrams. */
  sodium: number;
  label: boolean;
  items: number;
}
/**
 * The right answer for a case. `tol` is the share calories may be off either way; a macro may be off by a tenth
 * or 2 g, whichever is more. `label`: the numbers must have been read from a label.
 */
export interface Want {
  kcal: number;
  tol: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  /** Milligrams, the number most prone to unit mix-ups (g for mg, salt for sodium). Off by a tenth or 20 mg. */
  sodium?: number;
  label?: boolean;
}

const r1 = (n: number) => String(Math.round(n * 10) / 10);

/** Whether an answer passes, and in plain words what was off when it did not. */
export function score(got: Got, want: Want): { pass: boolean; why: string[] } {
  const why: string[] = [];
  const lo = want.kcal * (1 - want.tol),
    hi = want.kcal * (1 + want.tol);
  if (got.kcal < lo || got.kcal > hi) why.push(`kcal ${r1(got.kcal)}, want ${want.kcal} (${Math.round(lo)} to ${Math.round(hi)})`);
  for (const k of ['protein', 'carbs', 'fat'] as const) {
    const w = want[k];
    if (w == null) continue;
    const t = Math.max(2, w * 0.1);
    if (Math.abs(got[k] - w) > t) why.push(`${k} ${r1(got[k])} g, want ${w} g (${Math.round(w - t)} to ${Math.round(w + t)})`);
  }
  if (want.sodium != null) {
    const t = Math.max(20, want.sodium * 0.1);
    if (Math.abs(got.sodium - want.sodium) > t) why.push(`sodium ${Math.round(got.sodium)} mg, want ${want.sodium} mg (${Math.round(want.sodium - t)} to ${Math.round(want.sodium + t)})`);
  }
  if (want.label && !got.label) why.push('not read as a label');
  return { pass: !why.length, why };
}

/** The pull request may go in when every hard case (reading a label) passes and at least 70% of all cases do. */
export function gate(results: { pass: boolean; hard: boolean }[]) {
  const passed = results.filter((r) => r.pass).length,
    hardFails = results.filter((r) => r.hard && !r.pass).length;
  return { ok: hardFails === 0 && passed >= results.length * 0.7, passed, total: results.length, hardFails };
}
