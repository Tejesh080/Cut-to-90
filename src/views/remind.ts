import { S, act, render, reportError, save, toast } from '../app';
import { nextDay, sessions } from '../logic';
import { PROG } from '../data/workouts';
import { haptic, isNative, notificationsAllowed, scheduleReminders } from '../native';
import { DEFAULT_TIMES, planReminders, validTime, type RemindKind } from '../reminders';

// Reminders in Settings, and keeping the scheduled notifications in step with the log.

const ROWS: { k: RemindKind; label: string; hint: string }[] = [
  { k: 'weigh', label: 'Morning weigh-in', hint: 'Skipped once you have weighed in that day' },
  { k: 'log', label: "Log today's food", hint: 'Skipped once three things are logged that day' },
  { k: 'gym', label: 'Gym days', hint: 'Only on your gym days, skipped after a workout' },
];

/** Re-plans the next 7 days of reminders. Safe to call often; does nothing on the website. */
export async function syncReminders() {
  if (!isNative()) return;
  try {
    const prefs = S.prefs.remind ?? {};
    const any = ROWS.some((r) => prefs[r.k]);
    if (any && !(await notificationsAllowed(false))) return;
    const plan = planReminders(new Date(), prefs, S.prefs.gymDays, PROG[nextDay()].n, (d) => ({
      weighed: S.weights[d] != null,
      logged: S.days[d]?.e.length ?? 0,
      trained: sessions().some((s) => s.done && s.date === d),
    }));
    await scheduleReminders(plan);
  } catch (e) {
    reportError(e);
  }
}

export function remindCard() {
  const on = S.prefs.remind ?? {};
  const native = isNative();
  return `<div class="card" style="margin-top:16px"><h3>Reminders</h3>
  <p class="note">${native ? "Off unless you turn them on. Each one skips days when you've already done the thing." : 'Reminders work in the Android app.'}</p>
  <div class="rmd">${ROWS.map(
    (r) => `<div class="rmrow"><button class="switch" data-act="remind" data-k="${r.k}" aria-pressed="${!!on[r.k]}"${native ? '' : ' disabled'}><i></i><span><b>${r.label}</b><br><small>${r.hint}</small></span></button>${
      on[r.k] ? `<label class="rmat">At<input type="time" aria-label="${r.label} time" data-remind="${r.k}" value="${on[r.k]}"></label>` : ''
    }</div>`,
  ).join('')}</div></div>`;
}

act({
  async remind(k) {
    const kind = k as RemindKind;
    const cur = { ...(S.prefs.remind ?? {}) };
    if (cur[kind]) delete cur[kind];
    else {
      if (!(await notificationsAllowed(true))) {
        toast('Notifications are off for this app. Turn them on in Android settings, then try again.');
        return;
      }
      cur[kind] = DEFAULT_TIMES[kind];
      haptic('tap');
    }
    S.prefs.remind = cur;
    save();
    render(true);
    void syncReminders();
  },
});

if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const k = t.dataset?.remind as RemindKind | undefined;
    if (!k || !S.prefs.remind?.[k] || !validTime(t.value)) return;
    S.prefs.remind = { ...S.prefs.remind, [k]: t.value };
    save();
    void syncReminders();
  });
}
