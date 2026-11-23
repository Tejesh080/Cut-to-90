import { S, toast } from './app';
import { dayTotals } from './logic';
import { val } from './nutrients';
import { haptic } from './native';

const HIT = 'Protein target hit for today. Nice work.';

/**
 * Runs a logging action and gives feedback: a firm tap normally, a celebration when this log takes the day's
 * protein past the target. Shows `msg` as the toast unless the target was just hit.
 */
export function logged(date: string, fn: () => void, msg: string) {
  const before = val(dayTotals(date), 'protein');
  fn();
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
