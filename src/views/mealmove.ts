import { act, closeSheet, forms, openSheet, render, renderSheet, save, sheetView, toast } from '../app';
import { EDIT_DAYS_BACK, clockOf, moveMeal } from '../entryedit';
import { dayChoice, pickedDay, whereLabel } from '../foodlog';
import { peekDay } from '../logic';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { addDays, esc, fmt, timeLabel, today } from '../util';
import { haptic } from '../native';

// One sheet to move a whole meal: every food in it goes to another meal, day or time together, instead of
// opening each food in turn.

const M = { date: '', slot: 'l' as Slot, toDate: '', toSlot: 'l' as Slot, time: '' };
const entries = () => (peekDay(M.date)?.e ?? []).filter((e) => e.slot === M.slot);

export function openMealMove(date: string, slot: Slot) {
  const es = (peekDay(date)?.e ?? []).filter((e) => e.slot === slot);
  if (!es.length) return;
  Object.assign(M, { date, slot, toDate: date, toSlot: slot, time: clockOf(Math.min(...es.map((e) => e.t))) });
  openSheet('mealmove');
}

/** What is typed in the sheet, kept when a chip redraws it. */
function keepTyped(el: HTMLElement) {
  const f = el.closest('form');
  const time = f?.querySelector<HTMLInputElement>('input[name=time]')?.value;
  if (time) M.time = time;
}

sheetView('mealmove', () => {
  const t = today(),
    n = entries().length,
    c = dayChoice(M.toDate, t);
  const meal = SLOT_NAME[M.slot].toLowerCase();
  return {
    title: `Move ${meal}`,
    sub: `${fmt(n)} food${n === 1 ? '' : 's'} move together`,
    body: `<form data-form="mealmove" class="form">
    <div class="chips full" role="group" aria-label="Meal">${SLOTS.map((s) => `<button type="button" class="chip" data-act="mmslot" data-k="${s}" aria-pressed="${s === M.toSlot}">${SLOT_NAME[s]}</button>`).join('')}</div>
    <div class="chips full" role="group" aria-label="Day"><button type="button" class="chip" data-act="mmday" data-k="${t}" aria-pressed="${c === 'today'}">Today</button><button type="button" class="chip" data-act="mmday" data-k="${addDays(t, -1)}" aria-pressed="${c === 'yesterday'}">Yesterday</button></div>
    <div class="ewhen full"><label>Date<input name="date" type="date" value="${esc(M.toDate)}" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" required></label><label>Time<input name="time" type="time" value="${esc(M.time)}" required></label></div>
    <button class="btn wide full">Save</button></form>
    <p class="note" style="margin-top:10px">To change one food only, tap it in the meal.</p>`,
  };
});

act({
  mmslot(k, el) {
    keepTyped(el);
    M.toSlot = k as Slot;
    renderSheet();
  },
  mmday(k, el) {
    keepTyped(el);
    M.toDate = k;
    renderSheet();
  },
});

forms({
  mealmove(f) {
    const d = new FormData(f);
    const t = today();
    const date = pickedDay(String(d.get('date') || ''), t);
    if (!date) return toast('Pick a day in the last year, up to today');
    const time = String(d.get('time') || '');
    const moved = moveMeal({ date: M.date, slot: M.slot }, { date, slot: M.toSlot, time }, t);
    if (typeof moved === 'string') return toast(moved);
    const same = date === M.date && M.toSlot === M.slot;
    save();
    closeSheet();
    render(true);
    haptic('press');
    toast(same ? `${SLOT_NAME[M.slot]} is now at ${timeLabel(time)}` : `Moved ${fmt(moved)} food${moved === 1 ? '' : 's'} to ${whereLabel(M.toSlot, date, t)}`);
  },
});
