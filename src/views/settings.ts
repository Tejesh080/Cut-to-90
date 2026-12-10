import { remindCard } from './remind';
import { S, act, arm, closeSheet, drawTab, flushSave, forms, go, isArmed, openSheet, render, reportError, save, setState, sheetClosers, sheetView, toast, view } from '../app';
import { ACTIVITY, DIETS, PACES, calcTargets, calculatedTargets, checkCustomTargets, dietOf, kcalFloor, profileTargets, slowAtFloor, type Diet, type Profile, type Sex, type Targets } from '../nutrients';
import { backupSummary, defaultState, isValidBackup, migrate, type BackupSummary, type State } from '../state';
import { haptic, isNative, saveText, setHaptics } from '../native';
import { setCrashReports } from '../crash';
import { $, DAYS, esc, fmt, nice, num, setCurrency, today } from '../util';

declare const __APP_VERSION__: string;
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

let sexPick: Sex = 'm';
let dietPick: Diet | null = null;

const sexSeg = () =>
  `<div class="full"><small id="sexl">Sex (for energy and nutrient targets)</small><div class="seg" role="group" aria-labelledby="sexl" style="margin-top:4px">${(['m', 'f'] as Sex[])
    .map((s) => `<button type="button" data-act="psex" data-k="${s}" aria-pressed="${s === sexPick}">${s === 'm' ? 'Male' : 'Female'}</button>`)
    .join('')}</div></div>`;
const dietSeg = (on: Diet | null | undefined) =>
  `<div class="full"><small id="dietl">What do you eat? (for meal suggestions)</small><div class="seg" role="group" aria-labelledby="dietl" style="margin-top:4px">${DIETS.map((d) => `<button type="button" data-act="pdiet" data-k="${d.v}" aria-pressed="${d.v === on}">${d.label}</button>`).join('')}</div></div>`;
const bodyFields = (p: Partial<Profile>) => `<label>Age<input name="age" type="number" inputmode="numeric" min="18" max="100" required value="${p.age ?? ''}" placeholder="30"></label>
  <label>Height (cm)<input name="height" type="number" inputmode="decimal" step="any" min="120" max="230" required value="${p.heightCm ?? ''}" placeholder="175"></label>
  <label>Current weight (kg)<input name="start" type="number" inputmode="decimal" step="any" min="35" max="300" required value="${p.startKg ?? ''}" placeholder="90"></label>`;
const goalField = (p: Partial<Profile>) =>
  `<label>Goal weight (kg)<input name="goal" type="number" inputmode="decimal" step="any" min="35" max="300" required value="${p.goalKg ?? ''}" placeholder="80"></label>`;
const planFields = (p: Partial<Profile>) => `<label class="full">Activity<select name="activity">${ACTIVITY.map((a) => `<option value="${a.v}" ${a.v === (p.activity ?? 1.55) ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
  <label class="full">Pace<select name="pace" aria-describedby="pacenote">${PACES.map((x) => `<option value="${x}" ${x === (p.pace ?? 0.5) ? 'selected' : ''}>Lose ${x} kg a week</option>`).join('')}</select></label>
  <p class="note full" id="pacenote">0.5 kg a week is recommended. 1 kg a week is aggressive.</p>`;

/** The profile form in Settings. Diet is not in it: it is saved on tap, apart from the targets (`pdiet`). */
function profileFields(p: Profile) {
  sexPick = p.sex ?? sexPick;
  return sexSeg() + bodyFields(p) + goalField(p) + planFields(p);
}

/** The profile in a form, or the reason it isn't complete. The diet is left to the caller (targets don't depend on it). */
function readProfile(f: HTMLFormElement, preview = false): Profile | string {
  const d = new FormData(f);
  const age = num(d.get('age')),
    h = num(d.get('height')),
    s = num(d.get('start')),
    g = num(d.get('goal'));
  if (age == null || age < 18) return 'Cals and Reps is built for adults 18 and over.';
  if (h == null || h < 120 || h > 230) return 'Enter your height in cm';
  // Before a goal is typed, the live preview invites one instead of showing what reads like an error.
  if (preview && g == null && s != null && s >= 35) return 'Enter a goal weight to see your daily targets';
  if (s == null || g == null || s < 35 || g < 35) return 'Enter your current and goal weight in kg';
  if (g >= s) return 'Set a goal weight below your current weight';
  if (g / (h / 100) ** 2 < 18.5) return 'That goal is below a healthy weight for your height. Please choose a higher goal.';
  return { sex: sexPick, age, heightCm: h, startKg: s, goalKg: g, activity: num(d.get('activity')) ?? 1.55, pace: num(d.get('pace')) ?? 0.5 };
}

const inUseLine = (T: Targets, more = '') =>
  `<p class="note"><b class="inuse">In use: ${fmt(T.kcal)} kcal, ${fmt(Math.round(+T.protein || 0))} g protein${T.custom ? ' (your own)' : ''}</b>${more ? `<br>${more}` : ''}</p>`;

/**
 * The targets a profile works out to. In Settings `inUse` is the targets in use, so the preview says which
 * numbers count: your own targets are kept when the profile is saved, and can be swapped for these on purpose.
 */
function targetPreview(p: Profile | string, inUse?: Targets) {
  if (typeof p === 'string') return (inUse?.custom ? inUseLine(inUse) : '') + `<p class="note">${esc(p)}</p>`;
  const t = calcTargets(p);
  const kept = !!inUse && !!profileTargets(inUse, p).custom;
  const lead = !inUse
    ? ''
    : kept
      ? inUseLine(inUse, 'Saving your profile keeps them. Your profile works out to:')
      : inUse.kcal !== t.kcal || inUse.protein !== t.protein
        ? inUseLine(inUse, 'Saving your profile changes them to:')
        : '';
  // At the calorie floor the deficit can fall short of the pace asked for: say what it really gives.
  const slow = slowAtFloor(p, t.kcal);
  const pace =
    slow == null
      ? `Eating ${fmt(t.kcal)} gives a steady ${p.pace} kg a week.`
      : slow
        ? `${fmt(t.kcal)} kcal is the lowest Cals and Reps suggests, so expect about ${slow} kg a week. More steps or a more active routine will speed that up.`
        : `At ${fmt(t.kcal)} kcal and this activity level, your weight may barely move. Walking more is the way to speed it up.`;
  return `${lead}<div class="nutri"><div><b>${fmt(t.kcal)}</b><small>kcal</small></div><div><b>${t.protein}</b><small>protein g</small></div><div><b>${t.carbs}</b><small>carbs g</small></div><div><b>${t.fat}</b><small>fat g</small></div></div>
  <p class="note">Your body burns about ${fmt(t.tdee)} kcal a day (resting ${fmt(t.bmr)}). ${pace} Protein is set at 2 g per kg of goal weight to protect muscle.</p>${
    kept ? `<button type="button" class="ghost wide" data-act="userecalc" style="margin-top:12px">Use ${fmt(t.kcal)} kcal from my profile</button>` : ''
  }`;
}
/** The live preview for a form: Settings compares it with the targets in use, the welcome form has none yet. */
const previewFor = (f: HTMLFormElement) => targetPreview(readProfile(f, true), f.dataset.form === 'profile' ? S.targets : undefined);

const dayChips = (days: number[]) =>
  `<div class="chips wrapc">${DAYS.map((d, i) => `<button type="button" class="chip" data-act="tday" data-k="${i}" aria-pressed="${days.includes(i)}">${d}</button>`).join('')}</div>`;

// ---------- welcome / onboarding ----------
const wDays = [0, 1, 3, 4];
let wPlan = true;
function vWelcome() {
  const back = (n: number) => `<button type="button" class="ghost" data-act="wstep" data-k="${n}">Back</button>`;
  const next = (n: number) => `<button type="button" class="btn" data-act="wstep" data-k="${n}" style="flex:1">Continue</button>`;
  return `<section class="wrap"><form data-form="welcome" class="wz" data-step="1" novalidate>
  <div class="wzh" aria-hidden="true"><div class="steps"><i class="on"></i><i></i><i></i></div></div>
  <p class="sr" id="wzc" aria-live="polite">Step 1 of 3</p>
  <div class="ws s1">
   <h1 class="wzt">Cut to your goal weight, one plate at a time.</h1>
   <p class="kc">Log any food with full vitamins and minerals, follow a 4-day strength plan with video demos, and watch your weight trend. Free, private and offline.</p>
   <div class="card form"><h3 class="full">About you</h3>${sexSeg()}${bodyFields({})}</div>
   <div class="row wzn">${next(2)}</div>
  </div>
  <div class="ws s2">
   <h2 class="wzt">Your goal</h2>
   <div class="card form">${goalField({})}${planFields({})}</div>
   <div class="card" id="tprev" style="margin-top:12px"><p class="note">Fill in your goal to see your daily targets.</p></div>
   <div class="row wzn">${back(1)}${next(3)}</div>
  </div>
  <div class="ws s3">
   <h2 class="wzt">How you eat and train</h2>
   <div class="card form">${dietSeg(dietPick)}
    <div class="full"><button type="button" class="switch" data-act="wplan" aria-pressed="${wPlan}"><i></i><span><b>Suggest meals from the high-protein plan</b><br><small>A budget week of meals you can tick off, swap or ignore. Turn off to just log what you eat.</small></span></button></div></div>
   <div class="card" style="margin-top:12px"><h3>Gym days</h3><p class="note">Four sessions rotate through the week. Pick the days you can train.</p>${dayChips(wDays)}</div>
   <p class="note" style="margin-top:12px">Your data stays on this device. Cals and Reps is a general fitness and nutrition tool, not medical advice. If you're pregnant, have a medical condition or a history of disordered eating, talk to your doctor before dieting.</p>
   <div class="row wzn">${back(2)}<button class="btn" style="flex:1">Start</button></div>
  </div></form></section>`;
}

/** Moves the welcome form between its three steps without re-rendering, so typed values stay. */
function wizardStep(f: HTMLFormElement, n: number) {
  f.dataset.step = String(n);
  f.querySelectorAll('.steps i').forEach((d, i) => d.classList.toggle('on', i < n));
  const c = $('#wzc');
  if (c) c.textContent = `Step ${n} of 3`;
  const t = $('#tprev');
  if (n === 2 && t) t.innerHTML = previewFor(f);
  window.scrollTo(0, 0);
  f.querySelector<HTMLElement>(`.s${n} input, .s${n} button`)?.focus({ preventScroll: true });
}

view('welcome', vWelcome, undefined, () => ({ sub: 'Free, private, works offline', title: 'Welcome to Cals and Reps' }));

// ---------- settings ----------
function vSettings() {
  const p = S.profile!,
    T = S.targets;
  return `<section class="wrap">
  <button class="card procard" data-act="pro"><span class="prospark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/></svg></span><span><b>Cals and Reps Pro</b><small>Log meals by describing them or snapping a photo. Coming soon, ₹30 a month.</small></span><i aria-hidden="true"></i></button>
  <form data-form="profile" class="card form" style="margin-top:12px"><h3 class="full">Profile and targets</h3>${profileFields(p)}
  <div class="full" id="tprev">${targetPreview(p, T)}</div><button class="btn blue full">Save profile</button></form>
  <form data-form="targets" class="card form" style="margin-top:16px"><h3 class="full">Custom daily targets</h3>
  <p class="note full">Override the calculated numbers, for example to match a plan from your dietitian.</p>
  <label>Energy (kcal)<input name="kcal" type="number" inputmode="numeric" min="${kcalFloor(S.profile?.sex ?? 'm')}" max="6000" value="${T.kcal}"></label>
  <label>Protein (g)<input name="protein" type="number" inputmode="numeric" min="30" max="400" value="${T.protein}"></label>
  <label>Carbs (g)<input name="carbs" type="number" inputmode="numeric" min="0" max="900" value="${T.carbs}"></label>
  <label>Fat (g)<input name="fat" type="number" inputmode="numeric" min="20" max="300" value="${T.fat}"></label>
  <label>Fibre (g)<input name="fibre" type="number" inputmode="numeric" min="10" max="80" value="${T.fibre}"></label>
  <button class="btn blue full">Save targets</button>${T.custom ? '<p class="note full">Using your custom targets.</p>' : ''}</form>
  <div class="card" style="margin-top:16px"><h3>Plan and training</h3><div style="margin-bottom:10px">${dietSeg(dietOf(p))}</div>
  <button class="switch" data-act="plantoggle" aria-pressed="${S.prefs.plan}"><i></i><span><b>Meal plan suggestions on Today</b></span></button>
  <label style="margin-top:10px">Shopping list currency<select id="currency"><option value="INR" ${S.prefs.currency === 'INR' ? 'selected' : ''}>Indian rupees (₹)</option><option value="AUD" ${S.prefs.currency === 'AUD' ? 'selected' : ''}>Australian dollars ($)</option></select></label>
  <button class="switch" data-act="haptoggle" aria-pressed="${S.prefs.haptics !== false}"><i></i><span><b>Vibration feedback</b><br><small>A small buzz when you log food, tick a set or hit your protein</small></span></button>
  <button class="switch" data-act="crashtoggle" aria-pressed="${S.prefs.crash !== false}" style="margin-top:6px"><i></i><span><b>Send crash reports</b><br><small>If the app crashes, send the error (not your log or weight) so it gets fixed</small></span></button>
  <p class="note" style="margin:12px 0 4px">Gym days</p>${dayChips(S.prefs.gymDays)}</div>
  ${remindCard()}
  <div class="card" style="margin-top:16px"><h3>Your data</h3>
  <p class="note">Your log, weights and workouts are stored on this device only and never sent to a server. ${isNative() ? 'Back up before changing phones or uninstalling the app.' : 'The website counts anonymous page views (no cookies, nothing from your log). Back up before changing phones or clearing browser data.'}</p>
  <div class="row"><button class="ghost" data-act="export">${isNative() ? 'Save backup' : 'Download backup'}</button><button class="ghost" data-act="pickfile" data-k="importf">Restore backup</button><input id="importf" type="file" accept="application/json,.json" hidden></div>
  <div class="row" style="margin-top:10px"><button class="ghost" data-act="exportcsv">Food log as a spreadsheet</button></div>
  <p class="note" style="margin-top:6px">Every logged food with its date, meal, grams, calories and macros, as a CSV file for Excel, Google Sheets or your dietitian.</p>
  <div class="row" style="margin-top:10px"><button class="ghost" data-act="pickfile" data-k="importcsv">Import from another app</button><input id="importcsv" type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" hidden></div>
  <p class="note" style="margin-top:6px">Workouts from a Strong or Hevy export, or meals by day from a MyFitnessPal nutrition export. Importing the same file twice adds nothing new.</p>
  <div id="wipe"><div class="row" style="margin-top:10px"><button class="ghost danger" data-act="wipe">${isArmed('wipe') ? 'Tap again to delete everything' : 'Delete all my data'}</button></div>
  ${isArmed('wipe') ? '<p class="warn">This cannot be undone. Save a backup first if you might want it back.</p>' : ''}</div></div>
  <div class="card" style="margin-top:16px"><h3>About</h3>
  <p>Cals and Reps ${esc(VERSION)}. Food data: USDA FoodData Central (SR Legacy and FNDDS 2021 to 2023, public domain). Indian dishes: Indian Nutrient Databank (Vijayakumar, Dubasi, Awasthi and Jaacks, 2024). Paneer: Indian Food Composition Tables 2017 (ICMR-NIN). Barcode data: Open Food Facts (Open Database Licence). Exercise photos: Free Exercise DB (public domain). Technique videos are played from YouTube and belong to their creators. Nutrient targets: ICMR-NIN Nutrient Requirements for Indians, 2020.</p>
  <p class="note">General fitness and wellness information only. Not a medical device and not medical advice. <a href="privacy.html">Privacy policy</a></p></div></section>`;
}
view('settings', vSettings, undefined, () => ({ sub: 'Your targets, plan and data', title: 'Settings' }));

// ---------- restore a backup ----------
/** The backup just picked, already through migrate(), kept until the person says yes or closes the sheet. */
let restoring: State | null = null;
sheetClosers.push(() => (restoring = null));

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "It has food on 62 days, 18 workouts and 35 weigh-ins, logged up to 3 Dec." */
function backupLine(b: BackupSummary) {
  const food = b.foodDays ? `food on ${count(b.foodDays, 'day')}` : 'no food';
  const lifts = b.workouts ? count(b.workouts, 'workout') : 'no workouts';
  // A non-breaking hyphen keeps "weigh-ins" on one line.
  const kg = b.weighIns ? count(b.weighIns, 'weigh\u2011in') : 'no weigh\u2011ins';
  const upTo = b.lastDay ? `, logged up to ${nice(b.lastDay, b.lastDay.slice(0, 4) !== today().slice(0, 4))}` : '';
  return `It has ${food}, ${lifts} and ${kg}${upTo}.`;
}

sheetView('restore', () => {
  const b = backupSummary(restoring ?? defaultState());
  return {
    title: 'Restore this backup?',
    body: `<p>${esc(backupLine(b))} Restoring it replaces everything on this phone${b.lastDay ? ', including anything logged since then' : ''}.</p>
    <div class="row" style="margin-top:16px"><button class="btn" data-act="restoreok">Restore backup</button><button class="ghost" data-act="closesheet">Keep what I have</button></div>`,
  };
});

// ---------- live target preview ----------
document.addEventListener('input', (e) => {
  const f = (e.target as HTMLElement).closest('form');
  if (f && (f.dataset.form === 'welcome' || f.dataset.form === 'profile')) {
    const el = $('#tprev');
    if (el) el.innerHTML = previewFor(f);
  }
});

act({
  pdiet(k, el) {
    const d = DIETS.find((x) => x.v === k);
    if (!d) return;
    el.parentElement!.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    if (!S.profile) {
      dietPick = d.v;
      return;
    }
    // Diet only changes meal suggestions, so it is kept at once and the targets are left as they are.
    S.profile.diet = d.v;
    save();
    toast(`Meal suggestions now ${d.v === 'jain' ? d.label : d.label.toLowerCase()}`);
  },
  psex(k, el) {
    sexPick = k as Sex;
    el.parentElement!.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    const f = el.closest('form');
    const t = $('#tprev');
    if (f && t) t.innerHTML = previewFor(f);
  },
  /** Swaps your own targets for the ones the profile works out to, on purpose, and saves the profile with them. */
  userecalc(_k, el) {
    const f = el.closest('form');
    if (!f) return;
    const p = readProfile(f);
    if (typeof p === 'string') return toast(p);
    S.profile = { ...p, diet: S.profile?.diet };
    S.targets = calculatedTargets(p);
    save();
    render(true);
    toast(`Profile saved. Targets now ${fmt(S.targets.kcal)} kcal.`);
  },
  wstep(k, el) {
    const f = el.closest('form') as HTMLFormElement,
      to = +k,
      from = +(f.dataset.step ?? 1);
    if (to > from) {
      // Check this step's fields before moving on; the browser explains what is wrong.
      const fields = [...f.querySelectorAll<HTMLInputElement>(`.s${from} input, .s${from} select`)];
      if (!fields.every((i) => i.reportValidity())) return haptic('warning');
      if (from === 2) {
        const p = readProfile(f, true);
        if (typeof p === 'string') return toast(p);
      }
    }
    haptic('tap');
    wizardStep(f, to);
  },
  wplan(_k, el) {
    wPlan = !wPlan;
    el.setAttribute('aria-pressed', String(wPlan));
  },
  tday(k, el) {
    const list = S.profile ? S.prefs.gymDays : wDays;
    const i = list.indexOf(+k);
    if (i >= 0) list.splice(i, 1);
    else list.push(+k);
    list.sort();
    el.setAttribute('aria-pressed', String(i < 0));
    if (S.profile) save();
  },
  crashtoggle() {
    S.prefs.crash = S.prefs.crash === false;
    setCrashReports(S.prefs.crash, VERSION, isNative() ? 'android' : 'web');
    save();
    render(true);
  },
  haptoggle() {
    S.prefs.haptics = S.prefs.haptics === false;
    setHaptics(S.prefs.haptics);
    if (S.prefs.haptics) haptic('tap');
    save();
    render(true);
  },
  plantoggle() {
    S.prefs.plan = !S.prefs.plan;
    save();
    render(true);
  },
  async export() {
    try {
      const r = await saveText(`cals-and-reps-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json');
      if (r === 'downloaded') toast('Backup downloaded');
    } catch (e) {
      reportError(e);
      toast('Could not save the backup. Try again.');
    }
  },
  async exportcsv() {
    const n = Object.values(S.days).reduce((a, d) => a + d.e.length, 0);
    if (!n) return toast('Nothing logged yet');
    try {
      // The byte-order mark makes Excel read the file as UTF-8.
      const r = await saveText(`cals-and-reps-food-log-${today()}.csv`, '\ufeff' + (await import('../export')).foodLogCsv(S.days), 'text/csv');
      if (r === 'downloaded') toast('Food log downloaded');
    } catch (e) {
      reportError(e);
      toast('Could not save the food log. Try again.');
    }
  },
  /** Opens a file picker from a real button: a label around a hidden input cannot be reached with a keyboard or a switch. */
  pickfile(k) {
    const i = document.getElementById(k);
    if (i instanceof HTMLInputElement && i.type === 'file') i.click();
  },
  /** "Restore backup" in the sheet: the backup the person was shown replaces this phone's data, as before. */
  async restoreok() {
    const next = restoring;
    closeSheet();
    if (!next) return;
    setState(next);
    setCurrency(S.prefs.currency);
    await flushSave();
    toast('Backup restored');
    go('today');
  },
  wipe() {
    if (!arm('wipe', drawTab('settings', '#wipe'))) return;
    setState(defaultState());
    void flushSave().then(() => {
      toast('All data deleted');
      go('welcome');
    });
  },
});

document.addEventListener('change', async (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'currency') {
    S.prefs.currency = t.value === 'AUD' ? 'AUD' : 'INR';
    setCurrency(S.prefs.currency);
    save();
    toast(S.prefs.currency === 'INR' ? 'Prices now in rupees' : 'Prices now in dollars');
    return;
  }
  if (t.id === 'importcsv' && t.files?.[0]) {
    const file = t.files[0];
    t.value = '';
    try {
      // Loaded on first use: most people never import.
      const { applyImport, readImport } = await import('../importcsv');
      const r = file.size < 20_000_000 ? readImport(await file.text()) : null;
      if (!r) return toast('That file is not a Strong, Hevy or MyFitnessPal export');
      const { added, skipped } = applyImport(S, r);
      await flushSave();
      render(true);
      const what = r.kind === 'MyFitnessPal' ? 'meal' : 'workout';
      toast(added ? `Imported ${added} ${what}${added === 1 ? '' : 's'} from ${r.kind}${skipped ? `, ${skipped} already here` : ''}` : `Nothing new: ${skipped} ${what}${skipped === 1 ? ' was' : 's were'} already here`);
    } catch {
      toast('Could not read that file');
    }
    return;
  }
  if (t.id !== 'importf' || !t.files?.[0]) return;
  const file = t.files[0];
  t.value = '';
  try {
    const d = JSON.parse(await file.text());
    if (!isValidBackup(d)) throw new Error('bad');
    restoring = migrate(d);
  } catch {
    return toast('That file is not a Cals and Reps backup');
  }
  // Nothing changes until the person has seen what the file holds and said yes (restoreok).
  openSheet('restore');
});

forms({
  welcome(f) {
    const p = readProfile(f);
    if (typeof p === 'string') return toast(p);
    if (!dietPick) return toast('Choose what you eat: veg, veg + egg, non-veg or Jain');
    S.profile = { ...p, diet: dietPick };
    S.targets = calculatedTargets(p);
    S.prefs = { ...S.prefs, plan: wPlan, gymDays: wDays.slice() };
    S.weights[today()] ??= p.startKg;
    save();
    toast('You are set. Log your first meal.');
    go('today');
  },
  profile(f) {
    const p = readProfile(f);
    if (typeof p === 'string') return toast(p);
    // The diet is saved on its own tap; your own targets (typed in or from a check-in) stay.
    S.profile = { ...p, diet: S.profile?.diet };
    const before = S.targets;
    S.targets = profileTargets(before, p);
    save();
    render(true);
    toast(S.targets.custom ? 'Profile saved. Your own targets are kept.' : S.targets.kcal !== before.kcal || S.targets.protein !== before.protein ? 'Profile saved, targets updated' : 'Profile saved');
  },
  targets(f) {
    const d = new FormData(f);
    const g = (k: string) => {
      const v = num(d.get(k));
      return v == null ? null : Math.round(v);
    };
    const t = { kcal: g('kcal'), protein: g('protein'), carbs: g('carbs'), fat: g('fat'), fibre: g('fibre') };
    const problem = checkCustomTargets(t, S.profile?.sex ?? 'm');
    if (problem) return toast(problem);
    S.targets = { kcal: t.kcal!, protein: t.protein!, carbs: t.carbs!, fat: t.fat!, fibre: t.fibre!, custom: true };
    save();
    render(true);
    toast('Targets saved');
  },
});
