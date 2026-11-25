import { S, act, render, save, toast } from '../app';
import { retarget, weekCheckIn, type Advice, type CheckIn } from '../checkin';
import { dayTotals, sessions, wEntries } from '../logic';
import { haptic } from '../native';
import { kcalFloor, val } from '../nutrients';
import { MON, fmt, parseDate, tickSvg, today } from '../util';

// The weekly check-in card at the top of Progress. It appears once there is at least a week of history.

const short = (iso: string) => {
  const d = parseDate(iso);
  return `${d.getDate()} ${MON[d.getMonth()]}`;
};
const range = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? `${parseDate(a).getDate()} to ${short(b)}` : `${short(a)} to ${short(b)}`);

export function checkIn(): CheckIn | null {
  const p = S.profile;
  if (!p) return null;
  const end = today();
  const c = weekCheckIn({
    end,
    T: S.targets,
    sex: p.sex,
    eaten: (d) => {
      const t = dayTotals(d);
      return { kcal: val(t, 'kcal'), protein: val(t, 'protein'), n: S.days[d]?.e.length ?? 0 };
    },
    es: wEntries(S.weights),
    workouts: sessions()
      .filter((s) => s.done)
      .map((s) => s.date),
    planned: S.prefs.gymDays.length,
    adjusted: S.prefs.adjusted,
  });
  const history = Object.keys(S.days).some((d) => d <= c.from && S.days[d].e.length) || Object.keys(S.weights).some((d) => d <= c.from);
  return history ? c : null;
}

function adviceHtml(a: Advice, c: CheckIn) {
  const T = S.targets.kcal;
  switch (a.k) {
    case 'log':
      return `<p>Log food on at least 4 days this week, and next week's check-in can tell you whether your target is working.</p>`;
    case 'over':
      return `<p>You averaged ${fmt(a.by)} kcal a day over your target. Aim to land near ${fmt(T)} for a week before changing anything.</p>`;
    case 'wait':
      return `<p>Your target changed recently. Give it until ${short(a.until)} to show in your weight before changing it again.</p>`;
    case 'raise':
      return `<p>You're losing more than 1.2 kg a week, fast enough to cost muscle. Eating 150 kcal more a day should slow it a little.</p><button class="btn wide" data-act="ckset" data-k="${a.to}">Raise target to ${fmt(a.to)} kcal</button>`;
    case 'lower':
      return `<p>Your 7-day average has barely moved in 3 weeks. Check portions by weighing rice and oil for a few days, or eat 150 kcal less a day.</p><button class="btn wide" data-act="ckset" data-k="${a.to}">Lower target to ${fmt(a.to)} kcal</button>`;
    case 'floor':
      return `<p>Your weight has barely moved in 3 weeks and your target is already the lowest the app suggests. Add a daily walk or more steps instead of eating less, and check portions by weighing rice and oil.</p>`;
    default:
      return `<p>${c.wChange != null && c.wChange > 0.3 ? 'One week up is often water or salt. Keep the same target and look again next week.' : 'On track. Keep the same target this week.'}</p>`;
  }
}

const tile = (big: string, label: string, hit: boolean) =>
  `<div class="${hit ? 'hit' : ''}"><b class="num">${big}</b><small>${hit ? tickSvg : ''}${label}</small></div>`;

export function checkinCard(c: CheckIn) {
  const T = S.targets;
  const w =
    c.wNow == null
      ? 'No weigh-ins this week.'
      : `Weight: ${c.wNow.toFixed(1)} kg 7-day average${c.wChange == null ? '.' : Math.abs(c.wChange) < 0.05 ? ', the same as the week before.' : `, ${Math.abs(c.wChange).toFixed(1)} kg ${c.wChange < 0 ? 'down' : 'up'} on the week before.`}`;
  return `<div class="card ckin" style="margin-top:12px">
  <div class="ckh"><h3>Weekly check-in</h3><small class="num">${range(c.from, c.to)}</small></div>
  <div class="ckgrid">
  ${tile(`${c.logged}<span>/7</span>`, 'days logged', c.logged >= 5)}
  ${tile(c.avgKcal == null ? '-' : fmt(c.avgKcal), `avg kcal, target ${fmt(T.kcal)}`, c.avgKcal != null && Math.abs(c.avgKcal - T.kcal) <= T.kcal * 0.1)}
  ${tile(`${c.proteinDays}<span>/7</span>`, 'protein target days', c.proteinDays >= 5)}
  ${c.planned ? tile(`${c.workouts}<span>/${c.planned}</span>`, 'workouts', c.workouts >= c.planned) : tile(String(c.workouts), 'workouts', false)}
  </div>
  <p class="ckw">${w}</p>
  <div class="ckadv">${adviceHtml(c.advice, c)}</div></div>`;
}

act({
  ckset(k) {
    const p = S.profile;
    const kcal = +k;
    if (!p || !Number.isFinite(kcal) || kcal < kcalFloor(p.sex)) return;
    S.targets = retarget(S.targets, kcal);
    S.prefs.adjusted = today();
    save();
    haptic('success');
    render(true);
    toast(`Target set to ${fmt(kcal)} kcal. You can change it any time in Settings.`);
  },
});
