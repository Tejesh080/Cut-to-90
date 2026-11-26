import { S, closeSheet, forms, openSheet, render, save, sheetView, toast } from '../app';
import { haptic } from '../native';
import { dayLabel, esc, num, today } from '../util';

// The weigh-in sheet, opened from the + button, the Weight tile on Today and reminders.

let date = '';

/** Opens the weigh-in sheet for a day (today unless another day is being looked at). */
export function openWeight(d = today()) {
  date = d;
  openSheet('weight');
  setTimeout(() => document.querySelector<HTMLInputElement>('form[data-form=wsheet] input')?.focus(), 80);
}

sheetView('weight', () => {
  const d = date || today();
  const v = S.weights[d];
  return {
    title: 'Log weight',
    sub: d === today() ? 'Weigh in the morning, before eating' : `For ${dayLabel(d) === 'Yesterday' ? 'yesterday' : esc(dayLabel(d))}`,
    body: `<form data-form="wsheet" class="form"><label class="full">Weight (kg)<input name="kg" type="number" inputmode="decimal" step="any" min="30" max="300" value="${v ?? ''}" placeholder="e.g. ${esc(S.profile?.startKg ?? 80)}" autofocus></label><button class="btn wide full">${v ? 'Update' : 'Save'}</button></form>
    <p class="note" style="margin-top:10px">Your trend uses a 7-day average, so one high or low day doesn't matter.</p>`,
  };
});

forms({
  wsheet(f) {
    const v = num(new FormData(f).get('kg'));
    if (v == null || v < 30 || v > 300) return toast('Enter a weight between 30 and 300 kg');
    S.weights[date || today()] = Math.round(v * 10) / 10;
    save();
    closeSheet();
    render(true);
    haptic('press');
    toast('Weigh-in saved');
  },
});
