import { S, act, closeSheet, forms, go, openSheet, render, save, sheetView, toast } from '../app';
import { haptic } from '../native';
import { esc, num, today } from '../util';
import { openLog, openScan } from './food';
import { logDay, slotNow } from './today';
import { openAi } from './ai';
import { aiReady } from '../ai';
import { openPro } from './pro';

/** Opens AI logging when it is available (Pro, signed in, or a demo build); otherwise shows what Pro is. */
function aiOr(open: () => void) {
  if (aiReady()) return open();
  openPro();
}

// The + button: one sheet with the six ways to log something.

interface Tile {
  act: string;
  name: string;
  sub: string;
  icon: string;
  bg: string;
  fg: string;
  pro?: boolean;
}
const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const QUICK: Tile[] = [
  { act: 'qsearch', name: 'Search food', sub: 'Indian foods, recents', icon: I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'), bg: 'light-dark(#EEF2FD,#1F2742)', fg: 'var(--pro)' },
  { act: 'qscan', name: 'Scan barcode', sub: 'Packaged foods', icon: I('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>'), bg: 'var(--panel)', fg: 'var(--ink)' },
  { act: 'qsnap', name: 'Snap a meal', sub: 'Photo, AI estimates it', icon: I('<path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>'), bg: 'light-dark(#FDF1E7,#3A2414)', fg: 'light-dark(#B8560A,#F08A3C)', pro: true },
  { act: 'qdescribe', name: 'Describe meal', sub: 'Type what you ate', icon: I('<path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>'), bg: 'light-dark(#FDF1E7,#3A2414)', fg: 'light-dark(#B8560A,#F08A3C)', pro: true },
  { act: 'qweight', name: 'Log weight', sub: 'Morning weigh-in', icon: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3 3 0 0 1 6 0M12 10l1.5-1.5"/>'), bg: 'light-dark(#E7F5F1,#12302A)', fg: 'var(--okc)' },
  { act: 'qtrain', name: 'Start workout', sub: "Today's training plan", icon: I('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'), bg: 'var(--panel)', fg: 'var(--ink)' },
];

sheetView('quick', () => ({
  title: 'Quick add',
  sub: 'Log food, weight or a workout',
  body: `<div class="qgrid">${QUICK.map(
    (t) =>
      `<button class="qt" data-act="${t.act}" aria-label="${t.name}${t.pro ? ', Pro feature' : ''}"><span class="qi" style="--qb:${t.bg};--qc:${t.fg}">${t.icon}</span>${t.pro ? '<span class="pro" aria-hidden="true">PRO</span>' : ''}<span><b>${t.name}</b><small>${t.sub}</small></span></button>`,
  ).join('')}</div>`,
}));

sheetView('weight', () => {
  const v = S.weights[today()];
  return {
    title: 'Log weight',
    sub: 'Weigh in the morning, before eating',
    body: `<form data-form="wsheet" class="form"><label class="full">Weight (kg)<input name="kg" type="number" inputmode="decimal" step="any" min="30" max="300" value="${v ?? ''}" placeholder="e.g. ${esc(S.profile?.startKg ?? 80)}" autofocus></label><button class="btn wide full">${v ? 'Update' : 'Save'}</button></form>`,
  };
});

act({
  quickadd() {
    haptic('tap');
    openSheet('quick');
  },
  qsearch: () => openLog(slotNow(), logDay()),
  qscan: () => openScan(slotNow(), logDay()),
  qsnap: () => aiOr(() => openAi('photo', slotNow(), logDay())),
  qdescribe: () => aiOr(() => openAi('describe', slotNow(), logDay())),
  qweight() {
    openSheet('weight');
    setTimeout(() => document.querySelector<HTMLInputElement>('form[data-form=wsheet] input')?.focus(), 80);
  },
  qtrain() {
    closeSheet();
    go('train');
  },
});

forms({
  wsheet(f) {
    const v = num(new FormData(f).get('kg'));
    if (v == null || v < 30 || v > 300) return toast('Enter a weight between 30 and 300 kg');
    S.weights[today()] = Math.round(v * 10) / 10;
    save();
    closeSheet();
    render(true);
    haptic('press');
    toast('Weigh-in saved');
  },
});
