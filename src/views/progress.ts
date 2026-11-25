import { S, act, forms, render, save, toast, view } from '../app';
import { avg7, dayTotals, sessions, stalled, wEntries, weeklyRate } from '../logic';
import { val } from '../nutrients';
import { $, MON, addDays, esc, fmt, nice, num, parseDate, sum, today } from '../util';
import { EX, MAIN_LIFTS, PROG, e1rm } from '../data/workouts';

function weightCard() {
  const es = wEntries(S.weights),
    p = S.profile!;
  let stats = '',
    warn = '';
  if (es.length) {
    const last = es[es.length - 1][0],
      cur = avg7(es, last)!,
      lost = p.startKg - cur,
      rate = weeklyRate(es);
    let proj = 'Needs about 2 weeks of weigh-ins';
    if (rate != null) {
      if (rate < -0.05) {
        const d = new Date(parseDate(last).getTime() + ((cur - p.goalKg) / (-rate / 7)) * 864e5);
        proj = cur <= p.goalKg ? 'Goal reached' : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
      } else proj = 'Not trending down yet';
    }
    stats = `<div class="stats"><div class="stat"><b>${cur.toFixed(1)}</b><small>7-day avg kg</small></div><div class="stat"><b>${lost >= 0 ? '-' : '+'}${Math.abs(lost).toFixed(1)}</b><small>kg since ${p.startKg}</small></div><div class="stat"><b>${Math.max(0, cur - p.goalKg).toFixed(1)}</b><small>kg to ${p.goalKg}</small></div><div class="stat"><b>${rate == null ? '-' : (rate > 0 ? '+' : '') + rate.toFixed(2)}</b><small>kg per week</small></div></div><p class="note">Projected goal date: <b>${proj}</b></p>`;
    if (rate != null && rate < -1.2) warn = `<div class="warn">You're losing more than 1 kg a week. That's fast enough to cost muscle; consider eating a little more.</div>`;
    const st = stalled(es);
    if (st) warn = `<div class="warn">Your 7-day average has barely moved in 3 weeks (${st.from.toFixed(1)} to ${st.to.toFixed(1)} kg). Check portions by weighing rice and oil for a few days, or trim about 150 kcal.</div>`;
  }
  return `<div class="card"><h3>Body weight</h3>
  <form data-form="weigh" style="display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr) auto;gap:8px;margin:8px 0;align-items:end"><label>Date<input name="date" type="date" value="${today()}" max="${today()}"></label><label>Weight (kg)<input name="kg" type="number" inputmode="decimal" step="any" min="30" max="300" placeholder="${p.startKg}"></label><button class="btn blue">Log</button></form>
  ${stats}${warn}
  <div class="fig"><svg id="wchart" aria-label="Weight chart with 7-day average"></svg></div>
  <p class="note">Dots are daily weigh-ins; the line is the 7-day average. Weigh in each morning on the same scale and judge progress by the line.</p>
  ${es.length ? `<details><summary>All weigh-ins (${es.length})</summary><ul class="list">${es.slice().reverse().slice(0, 90).map((e) => `<li class="row sb"><span>${nice(e[0], true)}</span><span><b>${e[1].toFixed(1)} kg</b> <button class="ghost sm" data-act="wdel" data-k="${e[0]}" aria-label="Delete ${e[0]}">Delete</button></span></li>`).join('')}</ul></details>` : ''}</div>`;
}

function nutritionCard() {
  const d = today(),
    T = S.targets;
  const days = Array.from({ length: 14 }, (_, i) => addDays(d, i - 13));
  const k = days.map((x) => val(dayTotals(x), 'kcal')),
    pr = days.map((x) => val(dayTotals(x), 'protein'));
  const logged = days.filter((_, i) => k[i] > 0);
  if (!logged.length) return `<div class="card"><h3>Eating, last 14 days</h3><p class="empty">Log a few days of food to see your averages here.</p></div>`;
  const avgK = sum(k.filter((x) => x > 0), (x) => x) / logged.length,
    avgP = sum(pr.filter((x, i) => k[i] > 0), (x) => x) / logged.length;
  const max = Math.max(T.kcal * 1.3, ...k);
  const bars = k.map((x, i) => `<i class="${x > T.kcal * 1.05 ? 'over' : ''}" style="height:${((x / max) * 100).toFixed(1)}%" title="${nice(days[i])}: ${fmt(x)} kcal"></i>`).join('');
  return `<div class="card"><h3>Eating, last 14 days</h3>
  <div class="stats"><div class="stat"><b>${fmt(avgK)}</b><small>avg kcal (target ${fmt(T.kcal)})</small></div><div class="stat"><b>${Math.round(avgP)} g</b><small>avg protein (target ${T.protein})</small></div><div class="stat"><b>${logged.length}</b><small>days logged</small></div></div>
  <div class="bars7" aria-label="Calories per day for the last 14 days">${bars}<span class="tl" style="bottom:${((T.kcal / max) * 100).toFixed(1)}%"></span></div>
  <p class="note">Each bar is a day; the dashed line is your calorie target. Red bars are more than 5% over. Averages only count days you logged.</p></div>`;
}

function vProgress() {
  const done = sessions().filter((s) => s.done);
  const lifts = MAIN_LIFTS.map((k) => {
    const pts = done
      .slice()
      .reverse()
      .map((s) => {
        const d = (s.ex[k] ?? []).filter((x) => x.ok && +x.kg > 0 && +x.r > 0);
        return d.length ? Math.max(...d.map((x) => e1rm(+x.kg, +x.r))) : null;
      })
      .filter((v): v is number => v != null);
    if (!pts.length) return '';
    const a = pts[0],
      b = pts[pts.length - 1],
      mn = Math.min(...pts),
      rg = Math.max(...pts) - mn || 1;
    const path = pts.map((v, i) => `${pts.length === 1 ? 40 : ((i / (pts.length - 1)) * 76 + 2).toFixed(1)},${(26 - ((v - mn) / rg) * 24).toFixed(1)}`).join(' ');
    return `<div class="lift"><span><b>${EX[k].n}</b><br><small>estimated 1 rep max</small></span><span class="num" style="font-size:22px;font-weight:700;text-align:right">${b.toFixed(0)} kg<br><small>${b >= a ? '+' : ''}${(b - a).toFixed(1)} kg</small></span><svg viewBox="0 0 80 28" aria-hidden="true"><polyline points="${path}" fill="none" stroke="currentColor" stroke-width="2.2" style="color:var(--blue)"/>${pts.length === 1 ? `<circle cx="40" cy="14" r="3" fill="currentColor" style="color:var(--blue)"/>` : ''}</svg></div>`;
  }).join('');
  return `<section class="wrap">
  ${weightCard()}
  <div class="grid2">${nutritionCard()}<div class="card"><h3>Strength</h3>${lifts || '<p class="empty">Finish a workout to start tracking your main lifts.</p>'}</div></div>
  <div class="card" style="margin-top:16px"><h3>Recent workouts</h3>${done.length ? `<ul class="list">${done.slice(0, 10).map((s) => {
    const sets = Object.values(s.ex).flat().filter((x) => x.ok),
      vol = sum(sets, (x) => (+x.kg || 0) * (+x.r || 0));
    return `<li class="row sb"><span><b>${PROG[s.day].n}</b><br><small>${nice(s.date, true)}</small></span><span style="text-align:right">${sets.length} set${sets.length === 1 ? '' : 's'}<br><small>${fmt(vol)} kg moved</small></span></li>`;
  }).join('')}</ul>` : '<p class="empty">No finished workouts yet.</p>'}</div></section>`;
}

// ---------- chart ----------
let ro: ResizeObserver | null = null;
function hookChart() {
  const s = $<SVGSVGElement>('#wchart');
  if (!s) return;
  ro?.disconnect();
  ro = new ResizeObserver(() => drawW(s));
  ro.observe(s);
}
function drawW(s: SVGSVGElement) {
  const W = s.clientWidth,
    H = s.clientHeight;
  if (!W || !H) return;
  const es = wEntries(S.weights);
  if (es.length < 2) {
    s.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="axis" style="font-size:14px">Log two weigh-ins to see your trend</text>`;
    return;
  }
  const t0 = parseDate(es[0][0]).getTime(),
    t1 = Math.max(parseDate(es[es.length - 1][0]).getTime(), t0 + 6 * 864e5);
  const av = es.map((e) => [e[0], avg7(es, e[0])!] as [string, number]);
  const vals = es.map((e) => e[1]).concat(av.map((a) => a[1]));
  const lo = Math.floor(Math.min(...vals) - 0.5);
  let hi = Math.ceil(Math.max(...vals) + 0.5);
  if (hi - lo < 2) hi = lo + 2;
  const L = 36,
    R = 10,
    T = 10,
    B = 24;
  const x = (d: string) => L + ((parseDate(d).getTime() - t0) / (t1 - t0)) * (W - L - R),
    y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const step = hi - lo > 8 ? 2 : 1;
  let g = '';
  for (let v = lo; v <= hi; v += step) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const dots = es.map((e) => `<circle cx="${x(e[0]).toFixed(1)}" cy="${y(e[1]).toFixed(1)}" r="3.2" fill="var(--mute)" opacity=".55"/>`).join('');
  const line = `<polyline fill="none" stroke="var(--blue)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${av.map((a) => x(a[0]).toFixed(1) + ',' + y(a[1]).toFixed(1)).join(' ')}"/>`;
  const xl = W < 520 ? '' : `<text class="axis" x="${L}" y="${H - 6}">${esc(nice(es[0][0]))}</text><text class="axis" x="${W - R}" y="${H - 6}" text-anchor="end">${esc(nice(es[es.length - 1][0]))}</text>`;
  s.innerHTML = g + dots + line + xl;
}

view('progress', vProgress, hookChart, () => ({ sub: 'Weight, eating and strength', title: 'Progress' }));

act({
  wdel(k) {
    delete S.weights[k];
    save();
    render(true);
  },
});
forms({
  weigh(f) {
    const d = new FormData(f);
    const date = String(d.get('date') || today());
    const v = num(d.get('kg'));
    if (date > today()) return toast('That date is in the future');
    if (v == null || v < 30 || v > 300) return toast('Enter a weight between 30 and 300 kg');
    S.weights[date] = Math.round(v * 10) / 10;
    save();
    render(true);
    toast('Logged ' + nice(date));
  },
});
