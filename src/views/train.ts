import { S, act, go, render, save, toast, view } from '../app';
import { lastSets, nextDay, sessions } from '../logic';
import type { Session } from '../state';
import { $, DAYS, LOCALE, dowOf, esc, fmt, nice, num, pad, sum, tickSvg, today, weekStart } from '../util';
import { EX, ORDER, PROG, topOfRange, type Prescription } from '../data/workouts';
import { haptic, isNative } from '../native';
import { videoSrc } from '../video';

const openEx = new Set<string>();
const videoOn = new Set<string>();
const photoOn = new Set<string>();
let discardArm = false;

function vTrain() {
  const a = S.active ? S.lifts[S.active] : null;
  if (a) return vSession(a);
  const nd = nextDay(),
    d = today(),
    ws = weekStart(d),
    days = S.prefs.gymDays;
  const did = new Set(sessions().filter((s) => s.done && s.date >= ws).map((s) => dowOf(s.date)));
  const list = (k: string) => `<ol class="exl">${PROG[k].x.map((x) => `<li><span>${EX[x[0]].n}</span><b class="num">${x[1]} × ${x[2]}</b></li>`).join('')}</ol>`;
  const next = PROG[nd];
  const doneN = did.size;
  return `<section class="wrap">
  <div class="week">${DAYS.map((n, i) => `<div class="wd ${days.includes(i) ? 'gym' : ''} ${did.has(i) ? 'did' : ''} ${i === dowOf(d) ? 'now' : ''}">${n}<i></i></div>`).join('')}</div>
  <p class="note">Dark ring: planned gym day. Green: done. ${doneN} of ${days.length} sessions done this week.</p>
  <div class="card nextup"><span class="upill">Up next</span><h2>${next.n}</h2><p class="note" style="margin:0">${next.t} · ${next.x.length} exercises · about an hour plus a 10 to 15 minute walk</p>
  ${list(nd)}<button class="btn wide" data-act="start" data-k="${nd}">Start ${next.n}</button></div>
  <div class="sec"><h2>The rotation</h2><small>Miss a day and the next one waits</small></div>
  <div class="stack12">${ORDER.filter((k) => k !== nd)
    .map((k) => `<details class="card sesd"><summary><span><b>${PROG[k].n}</b><small>${PROG[k].t} · ${PROG[k].x.length} exercises</small></span></summary>${list(k)}<button class="ghost" data-act="start" data-k="${k}">Start ${PROG[k].n}</button></details>`)
    .join('')}</div>
  <div class="card" style="margin-top:12px"><h3>How each session runs</h3><ul class="cues"><li>Warm up 5 minutes on the bike, then 2 lighter ramp-up sets on the first lift.</li><li>Leave 1 to 2 reps in the tank on every set.</li><li>When every set hits the top of the rep range, add 2.5 kg (or the next dumbbell) next time.</li><li>Finish with a 10 to 15 minute incline walk at 10 to 12% and about 5 km/h.</li><li>Keep your 10,000 steps on rest days.</li></ul>
  <p class="note">New to lifting, injured, or managing a health condition? Get a trainer or physio to check your technique first.</p></div></section>`;
}

function vSession(s: Session) {
  const p = PROG[s.day];
  return `<section class="wrap">
  ${p.x.map((x) => exCard(s, x)).join('')}
  <div class="ex"><div class="exh"><h3>Finisher: incline walk</h3><span class="tgt">10 to 15 min</span></div><p class="note">Treadmill at 10 to 12% incline, about 5 km/h. Easy enough to talk.</p></div>
  <div class="row" style="margin:18px 0"><button class="btn" data-act="finish">Finish workout</button><button class="ghost" data-act="discard">${discardArm ? 'Tap again to discard' : 'Discard'}</button></div></section>`;
}

function player(k: string) {
  const e = EX[k];
  const src = videoSrc(e.v, isNative());
  if (videoOn.has(k) && src)
    return `<div class="player"><iframe src="${src}" title="${esc(e.n)} technique video" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`;
  const photo = photoOn.has(k);
  const label = photo ? 'Start position' : navigator.onLine ? 'Tap to play video' : 'Offline: tap for start and end positions';
  return `<button class="player ${photo ? 'photo' : ''}" data-act="vplay" data-k="${k}" aria-label="${photo ? 'Stop demo' : 'Play ' + esc(e.n) + ' video'}"><i class="f0" style="background-image:url(demos/${k}.jpg)"></i><i class="f1" style="background-image:url(demos/${k}.jpg)"></i><span class="ph">${label}</span>${photo ? '' : '<span class="pb"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg></span>'}</button>`;
}

function exCard(s: Session, [k, n, range, rest]: Prescription) {
  const e = EX[k],
    sets = s.ex[k] ?? [],
    last = lastSets(k, s.id),
    tp = topOfRange(range),
    sec = /s$/.test(range);
  let hint = 'First time: pick a weight you could lift 2 more times than the target.';
  if (last) {
    const ls = last.map((x) => `${x.kg || 0}${sec ? '' : ' kg'} x ${x.r || 0}`).join(', ');
    const hit = tp != null && last.length >= n && last.every((x) => +x.r >= tp);
    hint = `Last time: ${ls}. ` + (hit ? (sec ? 'Add 10 seconds or a plate on your back.' : 'You hit the top of the range: add 2.5 kg or the next dumbbell.') : 'Beat it by one rep on at least one set.');
  }
  const open = openEx.has(k);
  return `<div class="ex" id="ex-${k}"><div class="exh"><h3>${e.n}</h3><span class="tgt">${n} x ${range}</span></div>
  <small>${e.m} · rest ${rest >= 120 ? rest / 60 + ' min' : rest + ' s'}</small>
  <p class="hint">${hint}</p>
  <div class="sets"><div class="set seth"><span></span><span>${sec ? 'Added kg' : 'kg'}</span><span>${sec ? 'Seconds' : 'Reps'}</span><span></span></div>
  ${sets.map((x, i) => `<div class="set ${x.ok ? 'done' : ''}"><span>${i + 1}</span><input aria-label="Set ${i + 1} weight" type="number" inputmode="decimal" step="0.5" min="0" value="${x.kg ?? ''}" data-set="${k}|${i}|kg" placeholder="kg"><input aria-label="Set ${i + 1} reps" type="number" inputmode="numeric" min="0" value="${x.r ?? ''}" data-set="${k}|${i}|r" placeholder="${tp ?? ''}"><button class="chk" data-act="tickset" data-k="${k}|${i}" aria-pressed="${!!x.ok}" aria-label="Set ${i + 1} done">${tickSvg}</button></div>`).join('')}</div>
  <div class="row" style="margin-top:10px"><button class="ghost" data-act="form" data-k="${k}" aria-expanded="${open}">${open ? 'Hide how-to' : 'How to do it'}</button><button class="ghost" data-act="addset" data-k="${k}">Add set</button></div>
  ${open ? `${player(k)}<ul class="cues">${e.c.map((c) => `<li>${c}</li>`).join('')}</ul>${videoOn.has(k) ? `<button class="link" data-act="vstop" data-k="${k}">Close video</button>` : `<button class="link" data-act="vphoto" data-k="${k}">${photoOn.has(k) ? 'Stop photo demo' : 'Show start and end positions instead'}</button>`}` : ''}</div>`;
}

view('train', vTrain, undefined, () => {
  const s = S.active ? S.lifts[S.active] : null;
  if (!s) return { sub: 'Four sessions on rotation', title: 'Training' };
  const p = PROG[s.day];
  return { sub: `${nice(s.date)}, started ${new Date(s.t0).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' })}`, title: `${p.n}: ${p.t}` };
});

// ---------- rest timer ----------
let rest: { end: number; name: string; done?: boolean } | null = null;
let restT: number | undefined;
function startRest(sec: number, name: string) {
  rest = { end: Date.now() + sec * 1000, name };
  clearInterval(restT);
  restT = window.setInterval(drawRest, 250);
  drawRest();
}
function drawRest() {
  const el = $('#restbar')!;
  document.body.classList.toggle('resting', !!rest);
  if (!rest) {
    el.innerHTML = '';
    clearInterval(restT);
    return;
  }
  const left = Math.ceil((rest.end - Date.now()) / 1000);
  if (left <= 0) {
    if (!rest.done) {
      rest.done = true;
      try {
        navigator.vibrate?.([200, 100, 200]);
      } catch {
        /* not supported */
      }
    }
    el.innerHTML = `<div class="rest go" role="status"><b>Go</b><span class="rl">Rest over. Next set of ${esc(rest.name)}.</span><button data-act="restskip">Close</button></div>`;
    if (left < -20) {
      rest = null;
      drawRest();
    }
    return;
  }
  el.innerHTML = `<div class="rest" role="timer"><b>${Math.floor(left / 60)}:${pad(left % 60)}</b><span class="rl">Rest, then ${esc(rest.name)}</span><button data-act="restadd">+30 s</button><button data-act="restskip">Skip</button></div>`;
}
setInterval(() => {
  document.querySelectorAll('.player.photo').forEach((d) => {
    d.classList.toggle('alt');
    const p = d.querySelector('.ph');
    if (p) p.textContent = d.classList.contains('alt') ? 'End position' : 'Start position';
  });
}, 1300);

// ---------- actions ----------
function startSession(day: string) {
  const d = today();
  const ex: Session['ex'] = {};
  for (const [k, n] of PROG[day].x) {
    const last = lastSets(k);
    ex[k] = Array.from({ length: n }, (_, i) => ({ kg: last ? last[Math.min(i, last.length - 1)].kg ?? '' : '', r: '', ok: 0 }));
  }
  let id = `${d}-${day}`,
    i = 2;
  while (S.lifts[id]?.done) id = `${d}-${day}-${i++}`;
  if (!S.lifts[id]) S.lifts[id] = { id, day, date: d, ex, t0: Date.now(), done: 0 };
  S.active = id;
  save();
  go('train');
}
const cur = () => (S.active ? S.lifts[S.active] : null);

act({
  start(k) {
    if (S.active) return go('train');
    startSession(k);
  },
  form(k) {
    if (openEx.has(k)) openEx.delete(k);
    else openEx.add(k);
    render(true);
  },
  vplay(k) {
    if (photoOn.has(k)) photoOn.delete(k);
    else if (navigator.onLine) videoOn.add(k);
    else photoOn.add(k);
    render(true);
  },
  vstop(k) {
    videoOn.delete(k);
    render(true);
  },
  vphoto(k) {
    videoOn.delete(k);
    if (photoOn.has(k)) photoOn.delete(k);
    else photoOn.add(k);
    render(true);
  },
  tickset(k) {
    const [ex, i] = k.split('|');
    const s = cur();
    if (!s) return;
    const x = s.ex[ex][+i];
    x.ok = x.ok ? 0 : 1;
    const rx = PROG[s.day].x.find((e) => e[0] === ex)!;
    if (x.ok) {
      haptic('tap');
      if (x.r === '' || x.r == null) {
        const t = topOfRange(rx[2]);
        if (t) x.r = t;
      }
      startRest(rx[3], EX[ex].n);
    }
    save();
    render(true);
  },
  addset(k) {
    const s = cur();
    if (!s) return;
    const a = (s.ex[k] ??= []),
      l = a[a.length - 1];
    a.push({ kg: l ? l.kg : '', r: '', ok: 0 });
    save();
    render(true);
  },
  finish() {
    const s = cur();
    if (!s) return;
    const sets = Object.values(s.ex).flat().filter((x) => x.ok);
    s.done = 1;
    s.t1 = Date.now();
    S.active = null;
    rest = null;
    drawRest();
    save();
    haptic('success');
    toast(`${PROG[s.day].n} done: ${sets.length} set${sets.length === 1 ? '' : 's'}, ${fmt(sum(sets, (x) => (+x.kg || 0) * (+x.r || 0)))} kg moved`);
    render(true);
  },
  discard() {
    if (!discardArm) {
      discardArm = true;
      render(true);
      setTimeout(() => (discardArm = false), 4000);
      return;
    }
    discardArm = false;
    if (S.active) delete S.lifts[S.active];
    S.active = null;
    rest = null;
    drawRest();
    save();
    render(true);
  },
  restadd() {
    if (rest) {
      rest.end += 30000;
      rest.done = false;
      drawRest();
    }
  },
  restskip() {
    rest = null;
    drawRest();
  },
});

function setField(t: HTMLInputElement) {
  const [ex, i, f] = t.dataset.set!.split('|');
  const s = cur();
  const row = s?.ex[ex]?.[+i];
  if (!row) return null;
  const v = num(t.value);
  if (f === 'kg') row.kg = v == null ? '' : v;
  else row.r = v == null ? '' : v;
  return s;
}
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset?.set) setField(t);
});
document.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (!t.dataset?.set) return;
  const s = setField(t);
  if (!s) return;
  const [ex, i, f] = t.dataset.set.split('|');
  if (f === 'kg' && t.value !== '') {
    // Carry the weight down to later empty sets. Update the inputs in place: re-rendering here would
    // swallow the tap on the tick button that caused this blur.
    s.ex[ex].forEach((x, j) => {
      if (j > +i && !x.ok && x.kg === '') {
        x.kg = num(t.value) ?? '';
        const el = document.querySelector<HTMLInputElement>(`[data-set="${ex}|${j}|kg"]`);
        if (el) el.value = String(x.kg);
      }
    });
  }
  save();
});
