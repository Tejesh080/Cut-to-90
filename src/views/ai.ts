import { S, act, closeSheet, openSheet, render, renderSheet, save, sheetClosers, sheetView, toast } from '../app';
import { AiError, askAi, gramStep, itemVec, matchFood, photoToDataUrl, type AiItem } from '../ai';
import { SRC_LABEL, dbReady, loadDB, type Food } from '../foods';
import { logFood, logQuick } from '../logic';
import { val } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { $, clamp, esc, fmt, today } from '../util';
import { logged } from '../feedback';
import { forDayLabel, whereLabel } from '../foodlog';
import { haptic } from '../native';
import { openLog } from './food';

// AI food logging: describe a meal or snap a photo, check what the AI found, then save.

type Mode = 'describe' | 'photo' | 'thinking' | 'review' | 'error';
interface Row {
  it: AiItem;
  food: Food | null;
  g: number;
  keep: boolean;
}
const A = {
  mode: 'describe' as Mode,
  from: 'describe' as 'describe' | 'photo',
  slot: 'l' as Slot,
  date: '',
  text: '',
  image: '',
  rows: [] as Row[],
  note: '',
  left: undefined as number | undefined,
  sample: false,
  msg: '',
  code: '' as AiError['code'] | '',
};
let run = 0;

const spark =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/></svg>';
const cam = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const EXAMPLES = ['2 rotis, dal tadka and cucumber raita', '3 idli with sambar and coconut chutney', '1 plate chicken biryani and a glass of chaas', 'Poha with peanuts and a cup of chai'];

export function openAi(from: 'describe' | 'photo', slot: Slot, date = today()) {
  Object.assign(A, { mode: from, from, slot, date, text: '', image: '', rows: [], note: '', msg: '', code: '', sample: false });
  openSheet('ai');
  if (from === 'describe') setTimeout(() => $<HTMLTextAreaElement>('#ait')?.focus(), 120);
  if (!dbReady()) loadDB().catch(() => {});
}

const slotChips = () =>
  `<div class="chips" role="group" aria-label="Meal">${SLOTS.map((s) => `<button class="chip" data-act="aislot" data-k="${s}" aria-pressed="${s === A.slot}">${SLOT_NAME[s]}</button>`).join('')}</div>`;
/** "For yesterday" and the like when the meal is going to a day other than today, with what follows it. */
const withDay = (text: string) => {
  const day = A.date ? forDayLabel(A.date, today()) : '';
  return day ? `${esc(day)} · ${text}` : text;
};
const leftLine = () => withDay(A.left != null ? `${A.left} AI log${A.left === 1 ? '' : 's'} left today` : 'Cut to 90 Pro');

function describeBody() {
  return `${slotChips()}
  <label class="sr" for="ait">What did you eat?</label>
  <textarea id="ait" class="aitext" maxlength="500" rows="4" placeholder="What did you eat? For example: 2 rotis, a bowl of dal tadka and some cucumber raita">${esc(A.text)}</textarea>
  <div class="chips aiex" aria-label="Examples">${EXAMPLES.map((e, i) => `<button class="chip" data-act="aiex" data-k="${i}">${esc(e)}</button>`).join('')}</div>
  <button class="btn wide aigo" data-act="aiask">${spark}Estimate</button>
  <p class="note" style="margin-top:10px">Only what you type is sent to the AI, never your name or weight. You check every item before it's saved.</p>`;
}

function photoBody() {
  const shot = A.image
    ? `<div class="aishot has"><img src="${A.image}" alt="Your meal photo"><label class="ghost sm aire">Retake<input id="aif" type="file" accept="image/*" capture="environment" hidden></label></div>`
    : `<label class="aishot"><span class="qi">${cam}</span><b>Take or choose a photo</b><small>Whole plate in frame, from above works best</small><input id="aif" type="file" accept="image/*" capture="environment" hidden></label>`;
  return `${slotChips()}${shot}
  <label style="margin-top:12px">Anything the photo can't show? (optional)<input id="ait" maxlength="200" placeholder="e.g. cooked in ghee, 2 spoons of sugar in the chai" value="${esc(A.text)}"></label>
  <button class="btn wide aigo" data-act="aiask" ${A.image ? '' : 'disabled'} style="margin-top:12px">${spark}Estimate</button>
  <p class="note" style="margin-top:10px">Only the photo and your note are sent to the AI. You check every item before it's saved.</p>`;
}

function thinkingBody() {
  return `<div class="aithink" role="status" aria-live="polite">
  ${A.image ? `<div class="aithumb"><img src="${A.image}" alt=""><i></i></div>` : `<p class="aiquote">"${esc(A.text)}"</p>`}
  <p class="aistat"><span class="aispark">${spark}</span>Reading your meal</p>
  ${[72, 54, 64].map((w) => `<div class="skel"><i style="width:44px"></i><span><i style="width:${w}%"></i><i style="width:${w - 22}%"></i></span></div>`).join('')}</div>`;
}

function totals() {
  let k = 0,
    p = 0,
    c = 0,
    f = 0;
  for (const r of A.rows)
    if (r.keep) {
      const v = itemVec(r.it, r.food, r.g);
      k += val(v, 'kcal');
      p += val(v, 'protein');
      c += val(v, 'carbs');
      f += val(v, 'fat');
    }
  return { k, p, c, f };
}

function reviewBody() {
  const t = totals(),
    kept = A.rows.filter((r) => r.keep).length;
  if (!A.rows.length)
    return `<p class="warn">${esc(A.note || "I couldn't find any food in that.")}</p><div class="row" style="margin-top:12px"><button class="btn" data-act="airestart">Try again</button><button class="ghost" data-act="aisearch">Search instead</button></div>`;
  const rows = A.rows
    .map((r, i) => {
      const v = itemVec(r.it, r.food, r.g);
      const src = r.food ? `<span class="tag">${SRC_LABEL[r.food.src]}</span>${esc(r.food.name)}` : `<span class="tag est">AI estimate</span>No close match in the database`;
      const check = r.it.confidence !== 'high' ? `<span class="aiflag">${r.it.confidence === 'low' ? 'Check this food' : 'Check the amount'}</span>` : '';
      const step = gramStep(r.it.grams);
      return `<li class="airow${r.keep ? '' : ' off'}"><div class="aih"><span><b>${esc(r.it.name)}</b>${check}<small>${src}</small></span>
      <button class="x sm" data-act="aidrop" data-k="${i}" aria-label="${r.keep ? 'Remove' : 'Put back'} ${esc(r.it.name)}">${r.keep ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>'}</button></div>
      <div class="aiq"><div class="stepper" role="group" aria-label="Amount of ${esc(r.it.name)}"><button data-act="aiminus" data-k="${i}" aria-label="Less" ${r.keep ? '' : 'disabled'}>−</button><span class="num"><b>${fmt(r.g)} g</b><small>${r.g === r.it.grams && r.it.portion ? esc(r.it.portion) : `about ${step} g a step`}</small></span><button data-act="aiplus" data-k="${i}" aria-label="More" ${r.keep ? '' : 'disabled'}>+</button></div>
      <span class="num aik"><b>${fmt(val(v, 'kcal'))}</b><small>kcal · ${Math.round(val(v, 'protein'))} g protein</small></span></div></li>`;
    })
    .join('');
  return `<div class="card aitot"><div><small>${kept} item${kept === 1 ? '' : 's'}</small><b class="num">${fmt(t.k)}</b><small>kcal</small></div>
  <div class="aimac num"><span><i style="--c:var(--pro)"></i>${Math.round(t.p)} g protein</span><span><i style="--c:var(--carb)"></i>${Math.round(t.c)} g carbs</span><span><i style="--c:var(--fat)"></i>${Math.round(t.f)} g fat</span></div></div>
  ${A.sample ? '<p class="warn">Sample answer: AI logging switches on with Pro. Nothing here came from a real AI.</p>' : ''}
  ${A.note ? `<p class="note ainote">${spark}${esc(A.note)}</p>` : ''}
  <ul class="ailist">${rows}</ul>
  ${slotChips()}
  <button class="btn wide" data-act="aisave" ${kept ? '' : 'disabled'}>Add ${kept} to ${SLOT_NAME[A.slot].toLowerCase()}</button>
  <div class="row" style="justify-content:center;gap:16px;margin-top:4px"><button class="link" data-act="airestart">Start again</button><button class="link" data-act="aisearch">Search instead</button></div>
  <p class="note">AI estimates can be off, especially oil and portion sizes. Nutrients come from the food database where there is a close match.</p>`;
}

function errorBody() {
  const offline = A.code === 'network';
  return `<div class="aierr"><p class="warn" role="alert">${esc(A.msg)}</p>
  <div class="row" style="margin-top:12px">${A.code === 'limit' || A.code === 'pro' || A.code === 'off' ? '' : '<button class="btn" data-act="aiask">Try again</button>'}<button class="ghost" data-act="aisearch">${offline ? 'Search foods' : 'Search instead'}</button></div></div>`;
}

sheetView('ai', () => {
  const sub = leftLine();
  switch (A.mode) {
    case 'photo':
      return { title: 'Snap a meal', sub, body: photoBody() };
    case 'thinking':
      return { title: A.from === 'photo' ? 'Snap a meal' : 'Describe your meal', sub, body: thinkingBody() };
    case 'review':
      return { title: 'Check and save', sub: A.left != null ? sub : withDay('Tap the amounts to adjust'), body: reviewBody() };
    case 'error':
      return { title: "That didn't work", sub, body: errorBody() };
    default:
      return { title: 'Describe your meal', sub, body: describeBody() };
  }
});

async function ask() {
  const text = A.text.trim();
  if (A.from === 'describe' && text.length < 3) return toast('Describe what you ate first');
  if (A.from === 'photo' && !A.image) return toast('Take or choose a photo first');
  const mine = ++run;
  A.mode = 'thinking';
  haptic('tap');
  renderSheet();
  try {
    const r = await askAi(A.from === 'photo' ? { text, image: A.image } : { text });
    if (mine !== run || !document.querySelector('.aithink')) return;
    if (!dbReady()) await loadDB().catch(() => {});
    A.rows = r.items.map((it) => ({ it, food: matchFood(it, S.myFoods), g: it.grams, keep: true }));
    Object.assign(A, { note: r.note, left: r.left ?? A.left, sample: !!r.sample, mode: 'review' });
    haptic('success');
  } catch (e) {
    if (mine !== run) return;
    const err = e instanceof AiError ? e : new AiError('server', 'Something went wrong. Try again.');
    Object.assign(A, { mode: 'error', msg: err.message, code: err.code });
    haptic('warning');
  }
  renderSheet();
}

act({
  aislot(k) {
    A.slot = k as Slot;
    haptic('tap');
    renderSheet();
  },
  aiex(k) {
    A.text = EXAMPLES[+k];
    const t = $<HTMLTextAreaElement>('#ait');
    if (t) t.value = A.text;
    haptic('tap');
  },
  aiask: () => void ask(),
  aiminus(k) {
    const r = A.rows[+k];
    r.g = clamp(r.g - gramStep(r.it.grams), gramStep(r.it.grams), 2000);
    haptic('tap');
    renderSheet();
  },
  aiplus(k) {
    const r = A.rows[+k];
    r.g = clamp(r.g + gramStep(r.it.grams), 1, 2000);
    haptic('tap');
    renderSheet();
  },
  aidrop(k) {
    A.rows[+k].keep = !A.rows[+k].keep;
    haptic('tap');
    renderSheet();
  },
  airestart() {
    Object.assign(A, { mode: A.from, rows: [], note: '', msg: '', code: '' });
    renderSheet();
  },
  aisearch() {
    run++;
    openLog(A.slot, A.date || today());
  },
  aisave() {
    const keep = A.rows.filter((r) => r.keep);
    if (!keep.length) return;
    const d = A.date || today(),
      slot = A.slot;
    logged(
      d,
      () => {
        for (const r of keep) {
          if (r.food) logFood(d, slot, r.food, r.g);
          else {
            const v = itemVec(r.it, null, r.g);
            logQuick(d, slot, r.it.name, val(v, 'kcal'), val(v, 'protein'), val(v, 'carbs'), val(v, 'fat'));
          }
        }
      },
      `Added ${keep.length} item${keep.length === 1 ? '' : 's'} to ${whereLabel(slot, d, today())}`,
    );
    save();
    closeSheet();
    render(true);
  },
});

if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'ait') A.text = t.value;
  });
  document.addEventListener('change', async (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id !== 'aif' || !t.files?.[0]) return;
    try {
      A.image = await photoToDataUrl(t.files[0]);
      haptic('tap');
    } catch {
      toast("Couldn't open that photo. Try another one.");
    }
    renderSheet();
  });
  sheetClosers.push(() => run++);
}
