// Spreadsheet export of the food log, for the user's own records or a dietitian.
import { val } from './nutrients';
import { SLOTS, SLOT_NAME, type DayLog } from './state';

/** One CSV field: quoted when needed, and never read by a spreadsheet as a formula. */
export function csvCell(s: string): string {
  let t = String(s);
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

const one = (x: number) => String(Math.round(x * 10) / 10);

export function foodLogCsv(days: Record<string, DayLog>): string {
  const rows = [['Date', 'Meal', 'Food', 'Grams', 'Energy (kcal)', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Fibre (g)'].join(',')];
  for (const date of Object.keys(days).sort()) {
    const es = [...days[date].e].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
    for (const e of es)
      rows.push(
        [date, SLOT_NAME[e.slot], csvCell(e.name), e.g == null ? '' : one(e.g), String(Math.round(val(e.v, 'kcal'))), one(val(e.v, 'protein')), one(val(e.v, 'carbs')), one(val(e.v, 'fat')), one(val(e.v, 'fibre'))].join(','),
      );
  }
  return rows.join('\r\n') + '\r\n';
}
