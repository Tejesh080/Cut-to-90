import { act, closeSheet, go, openSheet, sheetView } from '../app';
import { $ } from '../util';
import { haptic } from '../native';
import { openLog, openScan } from './food';
import { logDay, slotNow } from './today';
import { openAi } from './ai';
import { aiReady } from '../ai';
import { openPro } from './pro';
import { openWeight } from './weight';
import { esc, today } from '../util';
import { forDayLabel } from '../foodlog';

/** Opens AI logging when it is available (Pro, signed in, or a demo build); otherwise shows what Pro is. */
function aiOr(open: () => void) {
  if (aiReady()) return open();
  openPro();
}

// The + button: one sheet with every way to log something.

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
  { act: 'qactivity', name: 'Log an activity', sub: 'A walk, a run, a sport or a home workout', icon: I('<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'), bg: 'light-dark(#E9F5EC,#16301F)', fg: 'var(--fib)' },
];

sheetView('quick', () => ({
  title: 'Quick add',
  // On a day other than today, say so before anything is logged.
  sub: esc(forDayLabel(logDay(), today())) || 'Log food, weight or a workout',
  body: `<div class="qgrid">${QUICK.map(
    (t) =>
      `<button class="qt" data-act="${t.act}" aria-label="${t.name}${t.pro ? ', Pro feature' : ''}"><span class="qi" style="--qb:${t.bg};--qc:${t.fg}">${t.icon}</span>${t.pro ? '<span class="pro" aria-hidden="true">PRO</span>' : ''}<span><b>${t.name}</b><small>${t.sub}</small></span></button>`,
  ).join('')}</div>`,
}));

act({
  quickadd() {
    haptic('tap');
    openSheet('quick');
  },
  qsearch: () => openLog(slotNow(), logDay()),
  qscan: () => openScan(slotNow(), logDay()),
  qsnap: () => aiOr(() => openAi('photo', slotNow(), logDay())),
  qdescribe: () => aiOr(() => openAi('describe', slotNow(), logDay())),
  qweight: () => openWeight(logDay()),
  qtrain() {
    closeSheet();
    go('train');
  },
  qactivity() {
    openSheet('activity'); // the sheet lives with the Train screen and opens on today
    // From another day on Today it is for that day, like everything else in this menu.
    const day = $<HTMLInputElement>('#sheet form[data-form=actsave] input[name=date]');
    if (day && logDay() !== today()) day.value = logDay();
  },
});
