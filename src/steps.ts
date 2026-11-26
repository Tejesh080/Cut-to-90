import type { DayLog, State } from './state';
import { addDays } from './util';

// Steps as a number against a goal the person sets. The count is typed in, or read from the phone.
// Days ticked as "10,000 done" before counts existed stay done.

export const STEP_GOAL = 10000;
const MIN_GOAL = 1000;
const MAX_GOAL = 100000;
const MAX_STEPS = 250000;

/** The daily goal: the person's own if set, kept within sensible limits, else 10,000. */
export function stepGoal(prefs: Pick<State['prefs'], 'stepGoal'>): number {
  const g = prefs.stepGoal;
  if (g == null || !Number.isFinite(g)) return STEP_GOAL;
  return Math.min(MAX_GOAL, Math.max(MIN_GOAL, Math.round(g)));
}

/** A typed step count as a whole number, or null when it is not a believable count. */
export function parseSteps(input: string): number | null {
  const t = input.replace(/[\s,]/g, '');
  if (!/^\d{1,6}$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_STEPS ? n : null;
}

/** The step count for a day, or null when none was typed or read. */
export const stepsOf = (L: DayLog | undefined): number | null => (typeof L?.st === 'number' ? L.st : null);

/** Whether the goal was reached that day. A real count decides; without one, an old tick still counts. */
export function stepsDone(L: DayLog | undefined, goal: number): boolean {
  const n = stepsOf(L);
  return n != null ? n >= goal : !!L?.steps;
}

/** The seven days ending on a day, oldest first, each with its count (if any) and whether the goal was reached. */
export function stepWeek(end: string, days: Record<string, DayLog>, goal: number): { date: string; n: number | null; done: boolean }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(end, i - 6);
    return { date, n: stepsOf(days[date]), done: stepsDone(days[date], goal) };
  });
}
