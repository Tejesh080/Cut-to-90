import { estNote } from '../estimate';
import { S, act, closeSheet, forms, openSheet, render, renderSheet, save, sheet, sheetView, toast } from '../app';
import { gramStep } from '../ai';
import { EDIT_DAYS_BACK, againFrom, applyDraft, draftOf, scaleDraft, setDate, setGrams, setItem, setSlot, setValue, type Draft } from '../entryedit';
import { chipLabel, getFood } from '../foods';
import { findEntry, removeEntry } from '../logic';
import { movedLabel } from '../foodlog';
import { I, META, val, type NKey } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { PLAN_FOODS } from '../data/plan';
import { $, addDays, dayLabel, esc, fmt, num, timeLabel, today } from '../util';
import { haptic } from '../native';

// The sheet for changing a food after it was logged: its name, how much, what was in a plan meal,
// calories and macros, which meal, and the day and time. Nothing is saved until "Save changes".

let D: Draft | null = null;
let delArm = false;
/** The Time box was typed in, so changing the meal keeps that time. */
let timeTouched = false;
/** The sheet this one was opened from (the food log), to go back to when done. */
let back: string | null = null;

export function openEntry(id: string) {
  const hit = findEntry(id);
  D = hit ? draftOf(hit.date, hit.e) : null;
  delArm = false;
  timeTouched = false;
  back = sheet && sheet !== 'edit' ? sheet : null;
  openSheet('edit');
}
/** Leaves the edit sheet after a change: back to the food log if it came from there, otherwise closed. */
function done() {
  if (back) openSheet(back);
  else closeSheet();
  render(true);
}

const MAIN: NKey[] = ['kcal', 'protein', 'carbs', 'fat'];
const MORE: NKey[] = ['fibre', 'sugar', 'satfat', 'sodium'];
const FRACTIONS: [number, string][] = [
  [0.5, 'Half'],
  [0.75, '¾'],
  [1.5, '1½ times'],
  [2, 'Double'],
];
const xSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/** A stored value as it should sit in a number box: whole calories and milligrams, one decimal for grams. */
function shown(d: Draft, k: NKey): string {
  const x = d.v[I[k]];
  if (x == null) return '';
  return k === 'kcal' || META[k].unit === 'mg' ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
}

function sumHtml(d: Draft) {
  const when = `${SLOT_NAME[d.slot]} · ${dayLabel(d.date)}`;
  return `<div><small>${esc(when)}</small><b class="num">${fmt(val(d.v, 'kcal'))}</b><small>kcal</small></div>
  <div class="aimac num"><span><i style="--c:var(--pro)"></i>${Math.round(val(d.v, 'protein'))} g protein</span><span><i style="--c:var(--carb)"></i>${Math.round(val(d.v, 'carbs'))} g carbs</span><span><i style="--c:var(--fat)"></i>${Math.round(val(d.v, 'fat'))} g fat</span></div>`;
}

function field(d: Draft, k: NKey) {
  const unit = META[k].unit;
  const label = k === 'kcal' ? 'Calories' : `${META[k].label} (${unit})`;
  return `<label>${label}<input data-nk="${k}" type="number" inputmode="decimal" step="any" min="0" value="${shown(d, k)}" ${d.v[I[k]] == null ? 'placeholder="No data"' : ''}></label>`;
}

/** Portions of the food this entry came from, when the app still knows it (recent foods, your foods, the database). */
function portionsOf(fid: number | string | null) {
  if (fid == null) return [];
  const f = S.recent.find((x) => x.id === fid) ?? S.myFoods.find((x) => x.id === fid) ?? getFood(fid);
  return f?.portions ?? [];
}

function amountHtml(d: Draft, fid: number | string | null) {
  const fractions = `<div class="chips wrapc" aria-label="Change the amount">${FRACTIONS.map(([f, l]) => `<button type="button" class="chip" data-act="escale" data-k="${f}">${l}</button>`).join('')}</div>`;
  if (d.items) {
    const rows = d.items
      .map(([id, g], i) => {
        const f = PLAN_FOODS[String(id)];
        const step = f.u ? f.u[0] : 10;
        const count = f.u ? Math.max(1, Math.round(g / f.u[0])) : 0;
        const name = f.l[0].toUpperCase() + f.l.slice(1);
        const amount = f.u ? `<b>${count} ${count === 1 ? f.u[1] : f.u[2]}</b><small>${fmt(g)} g</small>` : `<b>${fmt(g)} g</b>`;
        const kcal = ((f.v[0] ?? 0) * g) / 100,
          protein = ((f.v[1] ?? 0) * g) / 100;
        return `<li class="airow"><div class="aih"><span><b>${esc(name)}</b></span>${
          d.items!.length > 1 ? `<button type="button" class="x sm" data-act="eirm" data-k="${i}" aria-label="Remove ${esc(f.l)}">${xSvg}</button>` : ''
        }</div>
        <div class="aiq"><div class="stepper" role="group" aria-label="Amount of ${esc(f.l)}"><button type="button" data-act="eistep" data-k="${i}|${-step}" aria-label="Less" ${g - step <= 0 ? 'disabled' : ''}>−</button><span class="num">${amount}</span><button type="button" data-act="eistep" data-k="${i}|${step}" aria-label="More">+</button></div>
        <span class="num aik"><b>${fmt(kcal)}</b><small>kcal · ${Math.round(protein)} g protein</small></span></div></li>`;
      })
      .join('');
    return `<h3 class="eh">What was in it</h3><ul class="ailist">${rows}</ul><p class="note" style="margin:0 2px 4px">Whole meal</p>${fractions}`;
  }
  if (d.g) {
    const step = gramStep(d.g);
    const por = portionsOf(fid);
    const chips = por.length
      ? `<div class="chips" aria-label="Portions">${por.map(([l, g]) => `<button type="button" class="chip" data-act="epor" data-k="${g}" aria-pressed="${Math.abs((d.g ?? 0) - g) < 0.05}">${esc(chipLabel(l, g))} <small>${fmt(g)} g</small></button>`).join('')}</div>`
      : '';
    return `<label class="eamt" for="eg">Amount (g)</label>
    <div class="estep"><button type="button" data-act="estep" data-k="${-step}" aria-label="${step} g less" ${d.g - step <= 0 ? 'disabled' : ''}>−</button><input id="eg" type="number" inputmode="decimal" min="1" step="any" value="${d.g}"><button type="button" data-act="estep" data-k="${step}" aria-label="${step} g more">+</button></div>
    ${chips}${fractions}`;
  }
  return `<p class="note" style="margin:12px 2px 4px">This was logged without a weight${d.serv !== 1 ? `, now ${d.serv} times what you logged` : ''}. Scale it, or type the numbers below.</p>${fractions}`;
}

function body() {
  const d = D;
  const hit = d && findEntry(d.id);
  if (!d || !hit) return '<p class="empty">This food no longer exists.</p>';
  const t = today();
  return `<form data-form="esave" class="ef" novalidate>
  <div class="card aitot" id="esum">${sumHtml(d)}</div>
  <label>Name<input name="name" maxlength="80" autocomplete="off" value="${esc(d.name)}"></label>
  ${amountHtml(d, hit.e.fid)}
  <h3 class="eh">Nutrition</h3>
  <div class="evals">${MAIN.map((k) => field(d, k)).join('')}</div>
  <details class="emore"><summary>Fibre, sugars, saturated fat and sodium</summary><div class="evals">${MORE.map((k) => field(d, k)).join('')}</div></details>
  ${d.items ? '<p class="note" style="margin-top:6px">Changing an item above recounts these from the food data.</p>' : ''}
  ${d.est ? `<p class="note" style="margin-top:6px">${esc(estNote(d.est))}</p>` : ''}
  <h3 class="eh">Meal</h3>
  <div class="chips wrapc" role="group" aria-label="Meal">${SLOTS.map((s) => `<button type="button" class="chip" data-act="emeal" data-k="${s}" aria-pressed="${s === d.slot}">${SLOT_NAME[s]}</button>`).join('')}</div>
  <div class="ewhen"><label>Date<input name="date" type="date" value="${d.date}" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" required></label><label>Time<input name="time" type="time" value="${d.time}" required></label></div>
  <div class="esave"><button class="btn wide">Save changes</button></div>
  <div class="row eacts"><button type="button" class="ghost" data-act="eagain">Log again today</button><button type="button" class="ghost danger" data-act="edel">${delArm ? 'Tap again to delete' : 'Delete'}</button></div>
  </form>`;
}

sheetView('edit', () => ({ title: 'Edit food', sub: D ? esc(timeLabel(D.time)) : undefined, body: body() }));

/** The time under the sheet's title. */
function showTime() {
  const sub = $('.sheet-h p');
  if (sub && D) sub.textContent = timeLabel(D.time);
}

/** After typing: bring the other boxes and the summary up to date without redrawing the box being typed in. */
function refresh(skip?: Element | null) {
  if (!D) return;
  const d = D;
  const sum = $('#esum');
  if (sum) sum.innerHTML = sumHtml(d);
  document.querySelectorAll<HTMLInputElement>('.ef [data-nk]').forEach((el) => {
    if (el !== skip) el.value = shown(d, el.dataset.nk as NKey);
  });
}

if (typeof document !== 'undefined') {
  const onInput = (e: Event) => {
    const t = e.target as HTMLInputElement;
    if (!D || !t.closest?.('.ef')) return;
    if (t.name === 'name') D.name = t.value;
    else if (t.name === 'date') {
      // A food put in another meal takes that meal's time on the new day, unless a time was typed in.
      setDate(D, t.value, timeTouched);
      const box = $<HTMLInputElement>('.ef input[name=time]');
      if (box && box.value !== D.time) box.value = D.time;
      showTime();
      refresh();
    } else if (t.name === 'time') {
      D.time = t.value;
      timeTouched = true;
      showTime();
    } else if (t.id === 'eg') {
      const g = num(t.value);
      if (g && g > 0) {
        setGrams(D, g);
        refresh();
        document.querySelectorAll('[data-act=epor]').forEach((c) => c.setAttribute('aria-pressed', String(Math.abs(+(c as HTMLElement).dataset.k! - g) < 0.05)));
      }
    } else if (t.dataset.nk) {
      const n = num(t.value);
      if (n != null) {
        setValue(D, t.dataset.nk as NKey, n);
        refresh(t);
      }
    }
  };
  document.addEventListener('input', onInput);
  document.addEventListener('change', onInput);
}

/** Runs a change on the draft, then redraws the sheet. */
function change(fn: (d: Draft) => void) {
  if (!D) return;
  fn(D);
  delArm = false;
  haptic('tap');
  renderSheet();
}

act({
  estep: (k) => change((d) => setGrams(d, (d.g ?? 0) + +k)),
  epor: (k) => change((d) => setGrams(d, +k)),
  escale: (k) => change((d) => scaleDraft(d, +k)),
  eistep(k) {
    const [i, step] = k.split('|').map(Number);
    change((d) => setItem(d, i, (d.items?.[i]?.[1] ?? 0) + step));
  },
  eirm: (k) => change((d) => setItem(d, +k, 0)),
  emeal: (k) => change((d) => setSlot(d, k as Slot, timeTouched)),
  edel() {
    if (!D) return;
    if (!delArm) {
      delArm = true;
      renderSheet();
      setTimeout(() => (delArm = false), 4000);
      return;
    }
    removeEntry(D.id);
    haptic('warning');
    save();
    done();
    toast('Deleted');
  },
  eagain() {
    // What is on screen is logged, changes included; the food it came from stays as it was saved.
    const copy = D && againFrom(D, today());
    if (!copy) return;
    haptic('press');
    save();
    done();
    toast(copy.g ? `Logged again today, ${fmt(copy.g)} g` : 'Logged again today');
  },
});

forms({
  esave() {
    if (!D) return closeSheet();
    const moved = D.date !== D.from || D.slot !== findEntry(D.id)?.e.slot;
    const err = applyDraft(D, today());
    if (err) return toast(err);
    haptic('press');
    save();
    const { date, slot, from } = D;
    done();
    toast(moved ? `Moved to ${movedLabel(slot, date, from, today())}` : 'Saved');
  },
});
