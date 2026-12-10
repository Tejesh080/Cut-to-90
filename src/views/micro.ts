import { S } from '../app';
import { META, fmtAmount, hasGap, microAmount, microTargets, shownAmount, type NKey, type NVec } from '../nutrients';
import { clamp } from '../util';

// Page-free building blocks for nutrient totals, shared by Today and Meals (and testable without a DOM).

/** "at least " in front of a total that is only a lower bound because some foods have no data. */
const atLeast = (gap: boolean) => (gap ? 'at least ' : '');

export const mbar = (label: string, x: number, t: number, gap = false) =>
  `<div class="mbar"><small><span>${label}</span><span>${atLeast(gap)}${Math.round(x)} / ${t} g</span></small><i><b style="width:${clamp((x / (t || 1)) * 100, 0, 100).toFixed(0)}%"></b></i></div>`;

/**
 * The micronutrient rows with how many are at target, shared by the card here and Today's macro card. A total no
 * food has data for says "not known", not "at least 0"; one that is partly estimated from similar foods says
 * "about" (src/estimate.ts). The count matches Today's "8 of 20 at target" (nutrientRings() in todaybits.ts).
 */
export function microRows(tot: NVec, gaps: ReadonlySet<NKey> = new Set(), est: ReadonlySet<NKey> = new Set()) {
  const p = S.profile;
  if (!p) return null;
  const list = microTargets(p, S.targets.kcal);
  let onTarget = 0,
    counted = 0,
    partial = 0,
    estimated = 0,
    unknown = 0;
  const rows = list
    .map((m) => {
      const x = microAmount(tot, m.key);
      const meta = META[m.key];
      const gap = hasGap(gaps, m.key);
      const guess = !gap && (m.key === 'omega3' ? est.has('epa') || est.has('dha') : est.has(m.key));
      const none = gap && x === 0;
      if (none) unknown++;
      else if (gap) partial++;
      if (guess) estimated++;
      const pre = gap ? atLeast(true) : guess ? 'about ' : '';
      if (m.kind === 'info') return `<div class="mi"><span>${meta.label}</span><small>${none ? 'not known' : `${pre}${fmtAmount(x, meta.unit)} ${meta.unit}`}</small></div>`;
      if (none) {
        if (m.kind === 'min') counted++;
        return `<div class="mi unk"><span>${meta.label}</span><small>not known</small><i></i></div>`;
      }
      // Green, amber and red go by the rounded numbers in the row: "2.5 / 2.5 mg" is at target.
      const pct = (shownAmount(x, meta.unit) / shownAmount(m.v, meta.unit)) * 100;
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
      const amount = `${pre}${fmtAmount(x, meta.unit)}`;
      const label = m.kind === 'max' ? `${amount} of max ${fmtAmount(m.v, meta.unit)} ${meta.unit}` : `${amount} / ${fmtAmount(m.v, meta.unit)} ${meta.unit}`;
      return `<div class="mi ${cls}"><span>${meta.label}</span><small>${label}</small><i><b style="width:${clamp(pct, 0, 100).toFixed(0)}%"></b></i></div>`;
    })
    .join('');
  const gapNote =
    (partial ? ' "At least" means some foods here have no data for that nutrient, so the real amount is likely higher. Indian recipes have no vitamin B12, sugar or omega-3 data.' : '') +
    (unknown ? ' "Not known" means none of the foods here has data for it.' : '') +
    (estimated ? ' "About" means part of it is estimated from a similar food in the database, for foods from a label, the AI or a quick add that did not list it.' : '');
  const note = `Targets are ICMR-NIN 2020 values for Indian adults of your age and sex. Green means you've hit it, amber means under half.${gapNote}`;
  return { rows, onTarget, counted, note };
}

export function microCard(tot: NVec, open = false, title = 'Vitamins and minerals', gaps: ReadonlySet<NKey> = new Set()) {
  const m = microRows(tot, gaps);
  if (!m) return '';
  return `<details class="card" ${open ? 'open' : ''} style="margin-top:12px"><summary><span style="flex:1">${title}</span><small>${m.onTarget} of ${m.counted} at target</small></summary>
  <div class="micros">${m.rows}</div>
  <p class="note" style="margin-top:10px">${m.note}</p></details>`;
}
