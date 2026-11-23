import { S, act, forms, go, render, save, toast, view } from '../app';
import { dayLog, dayTotals, logPlanMeal, nextDay, peekDay, planDayFor, planMeal, sessions, totals, avg7, wEntries } from '../logic';
import { META, fmtAmount, microAmount, microTargets, val, type NVec } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { DAYN, addDays, clamp, esc, fmt, nice, num, plusSvg, tickSvg, today, uid, weekStart } from '../util';
import { PROG } from '../data/workouts';
import { openLog, openEntry, openSwap } from './food';
import { logged } from '../feedback';

const PC: Record<Slot, string> = { b: '#ffc82e', l: '#e0352b', s: '#ffffff', d: '#22a159' };
let fresh: Slot | null = null;

function barbell(eaten: Record<Slot, number>, ghost: Record<Slot, number>) {
  const order = SLOTS.map((k) => ({ k, p: eaten[k] || ghost[k] || 0, on: eaten[k] > 0 })).sort((a, b) => b.p - a.p);
  let L = '',
    R = '',
    xl = 166,
    xr = 434;
  for (const o of order) {
    if (o.p <= 0) continue;
    const h = Math.round(clamp(40 + o.p * 1.75, 40, 160)),
      w = 24,
      y = (85 - h / 2).toFixed(1);
    const cls = o.on ? 'pl' + (fresh === o.k ? ' new' : '') : 'gh',
      fill = o.on ? PC[o.k] : 'none';
    xl -= w + 3;
    L += `<rect class="${cls} l" x="${xl}" y="${y}" width="${w}" height="${h}" rx="5" fill="${fill}"/>`;
    R += `<rect class="${cls} r" x="${xr + 3}" y="${y}" width="${w}" height="${h}" rx="5" fill="${fill}"/>`;
    xr += w + 3;
  }
  return `<svg viewBox="0 0 600 170" role="img" aria-label="Barbell with one plate per meal eaten, sized by its protein"><rect x="6" y="80" width="588" height="10" rx="3" class="shaft"/><rect x="18" y="75" width="152" height="20" rx="4" class="sleeve"/><rect x="430" y="75" width="152" height="20" rx="4" class="sleeve"/><rect x="166" y="62" width="8" height="46" rx="2" class="collar"/><rect x="426" y="62" width="8" height="46" rx="2" class="collar"/>${L}${R}</svg>`;
}

const mbar = (label: string, x: number, t: number) =>
  `<div class="mbar"><small><span>${label}</span><span>${Math.round(x)} / ${t} g</span></small><i><b style="width:${clamp((x / (t || 1)) * 100, 0, 100).toFixed(0)}%"></b></i></div>`;

export function microCard(tot: NVec, open = false, title = 'Vitamins and minerals') {
  const p = S.profile;
  if (!p) return '';
  const list = microTargets(p, S.targets.kcal);
  let onTarget = 0,
    counted = 0;
  const rows = list
    .map((m) => {
      const x = microAmount(tot, m.key);
      const meta = META[m.key];
      if (m.kind === 'info') return `<div class="mi"><span>${meta.label}</span><small>${fmtAmount(x, meta.unit)} ${meta.unit}</small></div>`;
      const pct = (x / m.v) * 100;
      let cls = '';
      if (m.kind === 'min') {
        counted++;
        if (pct >= 100) {
          cls = 'ok';
          onTarget++;
        } else if (pct < 50) cls = 'low';
      } else if (pct > 100) cls = 'over';
      const label = m.kind === 'max' ? `${fmtAmount(x, meta.unit)} of max ${fmtAmount(m.v, meta.unit)} ${meta.unit}` : `${fmtAmount(x, meta.unit)} / ${fmtAmount(m.v, meta.unit)} ${meta.unit}`;
      return `<div class="mi ${cls}"><span>${meta.label}</span><small>${label}</small><i><b style="width:${clamp(pct, 0, 100).toFixed(0)}%"></b></i></div>`;
    })
    .join('');
  return `<details class="card" ${open ? 'open' : ''} style="margin-top:16px"><summary><span style="flex:1">${title}</span><small>${onTarget} of ${counted} at target</small></summary>
  <div class="micros">${rows}</div>
  <p class="note" style="margin-top:10px">Targets are Australian and New Zealand Nutrient Reference Values for your age and sex. Green means you've hit it, yellow means under half. Quick adds and some barcode foods carry no vitamin data.</p></details>`;
}

function slotCard(d: string, slot: Slot, i: number) {
  const L = peekDay(d);
  const es = (L?.e ?? []).filter((e) => e.slot === slot);
  const tot = totals(es);
  const head = `<div class="sloth"><span class="sw" style="--c:${PC[slot]}"></span><h3>${SLOT_NAME[slot]}</h3>${es.length ? `<span class="num">${fmt(val(tot, 'kcal'))} kcal · ${Math.round(val(tot, 'protein'))} g</span>` : ''}</div>`;
  const rows = es
    .map(
      (e) =>
        `<button class="entry" data-act="entry" data-k="${e.id}"><span><b>${esc(e.name)}</b><br><small>${e.g ? e.g + ' g · ' : ''}${Math.round(val(e.v, 'protein'))} g protein</small></span><span class="num">${fmt(val(e.v, 'kcal'))}</span></button>`,
    )
    .join('');
  let sugg = '';
  if (!es.length && S.prefs.plan && !L?.hide?.[slot]) {
    const m = planMeal(d, i);
    sugg = `<div class="sugg"><p><small>Plan suggestion</small><br><b>${esc(m.name)}</b> · ${fmt(val(m.v, 'kcal'))} kcal · ${Math.round(val(m.v, 'protein'))} g protein<br><small>${esc(m.text)}</small></p>
    <div class="row"><button class="ghost sm" data-act="plate" data-k="${slot}">${tickSvg.replace('<svg', '<svg style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:3"')} Ate this</button><button class="ghost sm" data-act="plswap" data-k="${slot}">Swap</button><button class="ghost sm" data-act="plhide" data-k="${slot}">Not today</button></div></div>`;
  }
  const y = peekDay(addDays(d, -1))?.e.filter((e) => e.slot === slot) ?? [];
  const copy = !es.length && y.length ? `<button class="link" data-act="sameyday" data-k="${slot}">Same as yesterday (${fmt(val(totals(y), 'kcal'))} kcal)</button>` : '';
  return `<div class="slot">${head}${rows}${sugg}<button class="add" data-act="logslot" data-k="${slot}">${plusSvg.replace('<svg', '<svg style="width:18px;height:18px;stroke:currentColor;stroke-width:3;fill:none"')} ${es.length || sugg ? 'Add food' : 'Log ' + SLOT_NAME[slot].toLowerCase()}</button>${copy}</div>`;
}

function vToday() {
  const d = today(),
    dow = planDayFor(d),
    T = S.targets,
    tot = dayTotals(d),
    L = peekDay(d);
  const p = val(tot, 'protein'),
    k = val(tot, 'kcal'),
    left = T.kcal - k;
  const eaten = {} as Record<Slot, number>,
    ghost = {} as Record<Slot, number>;
  SLOTS.forEach((s, i) => {
    eaten[s] = val(totals((L?.e ?? []).filter((e) => e.slot === s)), 'protein');
    ghost[s] = S.prefs.plan && !L?.hide?.[s] ? val(planMeal(d, i).v, 'protein') : T.protein / 4;
  });
  const act0 = S.active ? S.lifts[S.active] : null;
  const gym = S.prefs.gymDays.includes(dow),
    nd = nextDay();
  const wk = S.weights[d];
  const es = wEntries(S.weights),
    cur = es.length ? avg7(es, es[es.length - 1][0]) : null,
    pr = S.profile!;
  const pct = cur ? clamp(((pr.startKg - cur) / (pr.startKg - pr.goalKg || 1)) * 100, 0, 100) : 0;
  const thisWeek = sessions().filter((s) => s.done && s.date >= weekStart(d)).length;
  const train = act0
    ? `<h3>${PROG[act0.day].n} in progress</h3><p class="note">Started ${new Date(act0.t0).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}</p><a class="btn" href="#train">Continue workout</a>`
    : gym
      ? `<h3>Gym day: ${PROG[nd].n}</h3><p class="note">${PROG[nd].t}, ${PROG[nd].x.length} exercises, about an hour plus a 10 to 15 minute incline walk.</p><button class="btn" data-act="start" data-k="${nd}">Start ${PROG[nd].n}</button>`
      : `<h3>Rest day</h3><p class="note">Walk your 10,000 steps. Next session is ${PROG[nd].n}.</p><button class="ghost" data-act="start" data-k="${nd}">Train anyway</button>`;
  const html = `<section class="band"><div class="wrap hero">
  <div><p class="date">${DAYN[dow]} ${nice(d)}</p><h1>${Math.round(p)} g <span>of ${T.protein} g protein</span></h1>
  <p class="kc"><b>${fmt(Math.abs(left))}</b> kcal ${left >= 0 ? 'left' : 'over'} · ${fmt(k)} of ${fmt(T.kcal)} eaten</p>
  <div class="mbars">${mbar('Carbs', val(tot, 'carbs'), T.carbs)}${mbar('Fat', val(tot, 'fat'), T.fat)}${mbar('Fibre', val(tot, 'fibre'), T.fibre)}</div></div>
  <div class="bar">${barbell(eaten, ghost)}<div class="legend">${SLOTS.map((s) => `<span><i style="--c:${PC[s]}"></i>${SLOT_NAME[s]}</span>`).join('')}</div></div></div></section>
  <section class="wrap"><div class="slots">${SLOTS.map((s, i) => slotCard(d, s, i)).join('')}</div>
  ${microCard(tot)}
  <div class="grid2"><div class="card">${train}<p class="note" style="margin-top:12px">${thisWeek} of ${S.prefs.gymDays.length} sessions done this week</p></div>
  <div class="card"><h3>Daily habits</h3>
   <div class="check ${L?.steps ? 'done' : ''}" style="margin:8px 0 14px"><button class="chk" data-act="steps" aria-pressed="${!!L?.steps}" aria-label="10,000 steps done">${tickSvg}</button><span>10,000 steps</span></div>
   <form class="row" data-form="wtoday" style="align-items:flex-end"><label style="flex:1">Morning weigh-in (kg)<input name="kg" type="number" inputmode="decimal" step="any" min="30" max="300" value="${wk ?? ''}" placeholder="e.g. ${pr.startKg}"></label><button class="btn blue">${wk ? 'Update' : 'Save'}</button></form>
   <p class="note" style="margin-top:10px">${cur ? `7-day average ${cur.toFixed(1)} kg, ${Math.max(0, cur - pr.goalKg).toFixed(1)} kg to ${pr.goalKg}` : `Start ${pr.startKg} kg, goal ${pr.goalKg} kg`}</p>
   <div class="prog"><i style="width:${pct.toFixed(1)}%"></i></div></div></div>
  ${dow === 6 && S.prefs.plan ? prepCard(d) : ''}</section>
  <button class="fab" data-act="logslot" data-k="">${plusSvg} Add food</button>`;
  fresh = null;
  return html;
}

export function prepCard(d: string) {
  const ws = weekStart(d),
    t = S.prep[ws] ?? {};
  const items = [
    'Tray-bake 1.05 kg chicken breast with spices and lemon. It covers every lunch plus Tuesday and Saturday breakfast.',
    'Simmer 350 g dry red lentils for 15 minutes, about 900 g cooked dal for the week.',
    'Shred carrots and chop baby cos into one airtight tub lined with paper towel. Stays crisp for 5+ days.',
    'Cook basa and veg on the day, straight from the freezer, so nothing goes to waste.',
  ];
  return `<div class="card" style="margin-top:16px"><h3>Sunday 45 minute prep</h3><ul class="list" style="margin-top:8px">${items.map((p, i) => `<li class="check ${t[i] ? 'done' : ''}"><button class="chk" data-act="prep" data-k="${i}" aria-pressed="${!!t[i]}" aria-label="Done">${tickSvg}</button><span>${p}</span></li>`).join('')}</ul></div>`;
}

/** Slot to suggest when "Add food" is tapped without one: by time of day. */
export function slotNow(): Slot {
  const h = new Date().getHours();
  return h < 11 ? 'b' : h < 15 ? 'l' : h < 18 ? 's' : 'd';
}

view('today', vToday);

act({
  plate(k) {
    const slot = k as Slot,
      d = today(),
      i = SLOTS.indexOf(slot);
    logged(d, () => logPlanMeal(d, slot, planDayFor(d), i), `${SLOT_NAME[slot]} logged`);
    fresh = slot;
    save();
    render(true);
  },
  plswap: (k) => openSwap(k as Slot),
  plhide(k) {
    (dayLog(today()).hide ??= {})[k as Slot] = 1;
    save();
    render(true);
  },
  logslot: (k) => openLog((k as Slot) || slotNow()),
  entry: (k) => openEntry(k),
  sameyday(k) {
    const d = today(),
      y = peekDay(addDays(d, -1))?.e.filter((e) => e.slot === k) ?? [];
    for (const e of y) dayLog(d).e.push({ ...e, id: uid(), t: Date.now() });
    fresh = k as Slot;
    save();
    render(true);
    toast(`Copied ${y.length} item${y.length === 1 ? '' : 's'} from yesterday`);
  },
  steps() {
    const L = dayLog(today());
    L.steps = L.steps ? 0 : 1;
    save();
    render(true);
  },
  prep(k) {
    const ws = weekStart(today());
    const t = (S.prep[ws] ??= {});
    if (t[+k]) delete t[+k];
    else t[+k] = 1;
    for (const w of Object.keys(S.prep)) if (w < addDays(ws, -28)) delete S.prep[w];
    save();
    render(true);
  },
  goTrain: () => go('train'),
});

forms({
  wtoday(f) {
    const v = num(new FormData(f).get('kg'));
    if (v == null || v < 30 || v > 300) return toast('Enter a weight between 30 and 300 kg');
    S.weights[today()] = Math.round(v * 10) / 10;
    save();
    render(true);
    toast('Weigh-in saved');
  },
});
