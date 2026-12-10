import { S, toast } from './app';
import { dayTotals, peekDay } from './logic';
import { val } from './nutrients';
import { haptic } from './native';
import { flashLater } from './motion';

// The same word as the note under Today's calorie card ("Protein target reached for today").
const HIT = 'Protein target reached for today. Nice work.';

/**
 * Runs a logging action and gives feedback: a firm tap normally, a celebration when this log takes the day's
 * protein past the target. Shows `msg` as the toast unless the target was just hit.
 */
export function logged(date: string, fn: () => void, msg: string) {
  const before = val(dayTotals(date), 'protein');
  const had = new Set((peekDay(date)?.e ?? []).map((e) => e.id));
  fn();
  const added = (peekDay(date)?.e ?? []).filter((e) => !had.has(e.id)).map((e) => e.id);
  // Show where the food landed: the running total in the log sheet, or the meal on Today.
  flashLater(() => [
    document.querySelector('.fadded'),
    ...added.map((id) => {
      const el = document.querySelector(`#view [data-act="entry"][data-k="${CSS.escape(id)}"]`);
      // One food among several lights up on its own; a meal's only food lights up the whole meal.
      return el && el.parentElement && el.parentElement.querySelectorAll('.mfood').length > 1 ? el : el?.closest('li');
    }),
  ]);
  const after = val(dayTotals(date), 'protein');
  const t = S.targets.protein;
  if (before < t && after >= t) {
    haptic('success');
    toast(HIT);
  } else {
    haptic('press');
    toast(msg);
  }
}
