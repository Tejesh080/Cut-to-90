import { writeState, type State } from './state';
import { $, esc } from './util';
import { trackView } from './analytics';

/** The single app state object. Views read it, actions mutate it and call save() + render(). */
export let S: State;
export const setState = (s: State) => {
  S = s;
};

type Action = (k: string, el: HTMLElement, e: Event) => void;
export const ACT: Record<string, Action> = {};
export const FORMS: Record<string, (f: HTMLFormElement) => void> = {};
export const act = (a: Record<string, Action>) => Object.assign(ACT, a);
export const forms = (a: Record<string, (f: HTMLFormElement) => void>) => Object.assign(FORMS, a);

// ---------- persistence ----------
let saveTimer: number | undefined;
let saveWarned = false;
async function persist() {
  const ok = await writeState(S);
  if (!ok && !saveWarned) {
    saveWarned = true;
    toast('Could not save on this device. Download a backup from Settings.');
  }
  return ok;
}
export function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void persist(), 250);
}
export const flushSave = () => {
  clearTimeout(saveTimer);
  return persist();
};

// ---------- errors ----------
// Kept in memory so they can be attached to crash reports later (Sentry in the closed test).
const errors: { t: number; msg: string }[] = [];
let errorShown = false;
export const recentErrors = () => errors.slice();
export function reportError(e: unknown) {
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  errors.push({ t: Date.now(), msg: msg.slice(0, 300) });
  if (errors.length > 20) errors.shift();
  if (!errorShown) {
    errorShown = true;
    toast('Something went wrong. Your data is safe; try that again.');
  }
}

// ---------- routing and rendering ----------
export const TABS = ['today', 'meals', 'train', 'progress', 'shop', 'settings', 'welcome'] as const;
export type Tab = (typeof TABS)[number];
export let tab: Tab = 'today';
const views: Partial<Record<Tab, () => string>> = {};
const after: Partial<Record<Tab, () => void>> = {};
export const view = (t: Tab, fn: () => string, afterRender?: () => void) => {
  views[t] = fn;
  if (afterRender) after[t] = afterRender;
};

let pending = false;
/** Re-render the current tab. Skipped while the user is typing in the view, unless forced. */
export function render(force = false) {
  const ae = document.activeElement as HTMLElement | null;
  if (!force && ae?.closest?.('#view') && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) {
    pending = true;
    return;
  }
  pending = false;
  document.body.dataset.tab = tab;
  const v = $('#view')!;
  v.innerHTML = (views[tab] ?? views.today!)();
  document.querySelectorAll<HTMLAnchorElement>('.tabs a, .gear').forEach((a) => {
    const k = a.dataset.k ?? (a.classList.contains('gear') ? 'settings' : '');
    a.setAttribute('aria-current', k === tab ? 'page' : 'false');
  });
  after[tab]?.();
}
if (typeof document !== 'undefined') {
  document.addEventListener('focusout', () => setTimeout(() => pending && render(), 0));
}

export function route() {
  const h = location.hash.slice(1).split('?')[0] as Tab;
  const next: Tab = !S.profile ? 'welcome' : (TABS as readonly string[]).includes(h) && h !== 'welcome' ? h : 'today';
  const changed = next !== tab;
  tab = next;
  render(true);
  if (changed) window.scrollTo(0, 0);
  trackView(tab);
}
export function go(t: Tab) {
  if (location.hash === '#' + t) route();
  else location.hash = t;
}

// ---------- toast ----------
let toastTimer: number | undefined;
export function toast(msg: string) {
  const b = $('#toastbox')!;
  b.innerHTML = `<div class="toast" role="status">${esc(msg)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (b.innerHTML = ''), 3200);
}

// ---------- bottom sheet ----------
type SheetFn = () => { title: string; body: string };
const sheets: Record<string, SheetFn> = {};
export const sheetView = (k: string, fn: SheetFn) => (sheets[k] = fn);
export let sheet: string | null = null;
let lastFocus: HTMLElement | null = null;

export function openSheet(k: string) {
  if (!sheet) lastFocus = document.activeElement as HTMLElement;
  sheet = k;
  renderSheet();
}
export function renderSheet() {
  const el = $('#sheet')!;
  if (!sheet) {
    el.innerHTML = '';
    document.body.classList.remove('locked');
    return;
  }
  const s = sheets[sheet]();
  el.innerHTML = `<div class="sheet-bg" data-act="sheetbg"><div class="sheet-p" role="dialog" aria-modal="true" aria-labelledby="sheet-t">
  <div class="sheet-h"><h2 id="sheet-t">${s.title}</h2><button class="x" data-act="closesheet" aria-label="Close">&times;</button></div>
  <div class="sheet-b">${s.body}</div></div></div>`;
  document.body.classList.add('locked');
}
export function closeSheet() {
  sheet = null;
  renderSheet();
  lastFocus?.focus?.();
}
act({
  closesheet: () => closeSheet(),
  sheetbg: (_k, el, e) => {
    if (e.target === el) closeSheet();
  },
});
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheet) closeSheet();
  });
}
