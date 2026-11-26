import { S, closeSheet, forms, openSheet, render, save, sheetView, toast } from '../app';
import { dayLog, peekDay } from '../logic';
import { haptic } from '../native';
import { parseSteps, stepGoal, stepWeek, stepsOf } from '../steps';
import { DAYS, dayLabel, dowOf, esc, fmt, today } from '../util';

// The steps sheet, opened from the Steps tile on Today: the count for the day, the last week and the daily goal.

let date = '';

/** Opens the steps sheet for a day (today unless another day is being looked at). */
export function openSteps(d = today()) {
  date = d;
  openSheet('steps');
}

/** Seven bars for the week ending on the day, each as tall as its share of the goal. */
function weekBars(d: string, goal: number) {
  const week = stepWeek(d, S.days, goal);
  const top = Math.max(goal, ...week.map((x) => x.n ?? 0));
  return `<div class="stbars" style="--g:${((goal / top) * 100).toFixed(1)}%" role="img" aria-label="${week.filter((x) => x.done).length} of these 7 days reached the goal">${week
    .map((x) => {
      const h = x.n != null ? Math.max(4, (x.n / top) * 100) : x.done ? (goal / top) * 100 : 0;
      return `<span><span><i class="${x.done ? 'on' : ''}" style="height:${h.toFixed(1)}%"></i></span>${x.date === d ? `<b>${DAYS[dowOf(x.date)][0]}</b>` : DAYS[dowOf(x.date)][0]}</span>`;
    })
    .join('')}</div>`;
}

sheetView('steps', () => {
  const d = date || today(),
    goal = stepGoal(S.prefs),
    n = stepsOf(peekDay(d));
  return {
    title: 'Steps',
    sub: d === today() ? 'Today' : esc(dayLabel(d)),
    body: `<div class="card stsum"><div><small>${d === today() ? 'So far today' : 'That day'}</small><b class="num">${n != null ? fmt(n) : '0'}</b><small class="num">of ${fmt(goal)} steps</small></div>${weekBars(d, goal)}</div>
    <form data-form="stepsave" class="form" style="margin-top:14px"><label class="full">Steps ${d === today() ? 'today' : 'that day'}<input name="n" type="text" inputmode="numeric" autocomplete="off" maxlength="9" value="${n ?? ''}" placeholder="e.g. 7,500"></label><button class="btn wide full">Save</button></form>
    <form data-form="stepgoal" class="form stgoal"><label>Daily goal<input name="goal" type="text" inputmode="numeric" autocomplete="off" maxlength="7" value="${goal}"></label><button class="ghost">Set goal</button></form>
    <p class="note" style="margin-top:10px">Look up today's count in your phone's health app or on your watch and type it here.</p>`,
  };
});

forms({
  stepsave(f) {
    const raw = String(new FormData(f).get('n') || '').trim();
    const d = date || today();
    if (!raw) {
      const L = peekDay(d);
      if (L) delete L.st;
    } else {
      const n = parseSteps(raw);
      if (n == null) return toast('Enter a whole number of steps, like 7500');
      const L = dayLog(d);
      L.st = n;
      delete L.steps; // a real count replaces an old tick
    }
    save();
    closeSheet();
    render(true);
    haptic('press');
    toast(raw ? 'Steps saved' : 'Steps cleared');
  },
  stepgoal(f) {
    const n = parseSteps(String(new FormData(f).get('goal') || ''));
    if (n == null || n < 1000 || n > 100000) return toast('Set a goal between 1,000 and 100,000 steps');
    S.prefs.stepGoal = n;
    save();
    render(true);
    openSheet('steps');
    toast(`Goal set to ${fmt(n)} steps a day`);
  },
});
