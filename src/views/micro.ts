import { S } from '../app';
import { META, fmtAmount, hasGap, microAmount, microTargets, type NKey, type NVec } from '../nutrients';
import { clamp } from '../util';

// Page-free building blocks for nutrient totals, shared by Today and Meals (and testable without a DOM).

/** "at least " in front of a total that is only a lower bound because some foods have no data. */
const atLeast = (gap: boolean) => (gap ? 'at least ' : '');

export const mbar = (label: string, x: number, t: number, gap = false) =>
  `<div class="mbar"><small><span>${label}</span><span>${atLeast(gap)}${Math.round(x)} / ${t} g</span></small><i><b style="width:${clamp((x / (t || 1)) * 100, 0, 100).toFixed(0)}%"></b></i></div>`;

export function microCard(tot: NVec, open = false, title = 'Vitamins and minerals', gaps: ReadonlySet<NKey> = new Set()) {
  const p = S.profile;
  if (!p) return '';
  const list = microTargets(p, S.targets.kcal);
  let onTarget = 0,
    counted = 0,
    partial = 0;
  const rows = list
    .map((m) => {
      const x = microAmount(tot, m.key);
      const meta = META[m.key];
      const gap = hasGap(gaps, m.key);
      if (gap) partial++;
      if (m.kind === 'info') return `<div class="mi"><span>${meta.label}</span><small>${atLeast(gap)}${fmtAmount(x, meta.unit)} ${meta.unit}</small></div>`;
      const pct = (x / m.v) * 100;
      let cls = '';
      if (m.kind === 'min') {
        counted++;
        if (pct >= 100) {
          cls = 'ok';
          onTarget++;
        } else if (gap) cls = 'part';
        else if (pct < 50) cls = 'low';
      } else if (pct > 100) cls = 'over';
      else if (gap) cls = 'part';
      const amount = `${atLeast(gap)}${fmtAmount(x, meta.unit)}`;
      const label = m.kind === 'max' ? `${amount} of max ${fmtAmount(m.v, meta.unit)} ${meta.unit}` : `${amount} / ${fmtAmount(m.v, meta.unit)} ${meta.unit}`;
      return `<div class="mi ${cls}"><span>${meta.label}</span><small>${label}</small><i><b style="width:${clamp(pct, 0, 100).toFixed(0)}%"></b></i></div>`;
    })
    .join('');
  const gapNote = partial
    ? ' "At least" means some foods here have no data for that nutrient, so the real amount is likely higher. Indian recipes have no vitamin B12, sugar or omega-3 data, and quick adds have no vitamin or mineral data.'
    : '';
  return `<details class="card" ${open ? 'open' : ''} style="margin-top:16px"><summary><span style="flex:1">${title}</span><small>${onTarget} of ${counted} at target</small></summary>
  <div class="micros">${rows}</div>
  <p class="note" style="margin-top:10px">Targets are ICMR-NIN 2020 values for Indian adults of your age and sex. Green means you've hit it, yellow means under half.${gapNote}</p></details>`;
}
