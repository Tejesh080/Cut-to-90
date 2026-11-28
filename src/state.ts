import type { RemindPrefs } from './reminders';
import type { Food } from './foods';
import type { NKey, NVec, Profile, Targets } from './nutrients';
import { SHOP_TEMPLATE, type ShopItem } from './data/shop';
import { PROG, sameAsDefault, type Prescription, type ProgSession, type Programme } from './data/workouts';
import type { Used } from './usage';

export type Slot = 'b' | 'l' | 's' | 'd';
export const SLOTS: Slot[] = ['b', 'l', 's', 'd'];
export const SLOT_NAME: Record<Slot, string> = { b: 'Breakfast', l: 'Lunch', s: 'Snacks', d: 'Dinner' };

export interface Entry {
  id: string;
  slot: Slot;
  name: string;
  fid: number | string | null; // food id, null for plan meals and quick adds
  g: number | null; // grams eaten, null for quick add
  v: NVec; // nutrients for this amount
  x?: NKey[]; // nutrients only partly known (some foods in a plan meal had no data); v holds the known part
  plan?: string; // "day-slotIndex" when logged from the meal plan
  items?: [number | string, number][]; // what a plan meal was made of, as [plan food id, grams], so each item can be changed later
  t: number;
}
/** st: steps counted or typed for the day. steps: the old yes or no tick from before counts existed. w: water in ml. */
export interface DayLog { e: Entry[]; st?: number; steps?: 0 | 1; w?: number; hide?: Partial<Record<Slot, 1>> }
/** rir: reps the person could still have done (0 to 3, 3 meaning 3 or more), asked after a set is ticked; optional. */
export interface SetRow { kg: number | ''; r: number | ''; ok: 0 | 1; rir?: number }
/** plan: this workout's own exercises as [exercise, sets, reps, rest seconds], given when the workout starts so
 * later programme edits never change it, and replaced when an exercise is swapped, added or removed mid-workout.
 * name, min: another activity (day "other"): what it was and for how many minutes. */
export interface Session { id: string; day: string; date: string; ex: Record<string, SetRow[]>; plan?: Prescription[]; name?: string; min?: number; t0: number; t1?: number; done: 0 | 1 }

export interface State {
  v: 2;
  profile: Profile | null;
  targets: Targets;
  prefs: { plan: boolean; gymDays: number[]; haptics: boolean; currency: 'INR' | 'AUD'; crash?: boolean; adjusted?: string; remind?: RemindPrefs; stepGoal?: number; waterGoal?: number; health?: boolean }; // crash: undefined means on. adjusted: when the weekly check-in last changed the calorie target. health: steps are read from Health Connect
  days: Record<string, DayLog>;
  weights: Record<string, number>;
  myFoods: Food[];
  recent: Food[];
  shop: { items: ShopItem[]; have: Record<string, 1>; trim: boolean; checked: string };
  lifts: Record<string, Session>;
  active: string | null;
  prep: Record<string, Record<number, 1>>;
  used: Used; // how often each food was logged, the amount last time and when
  prog?: Programme; // the person's own training programme; undefined means the built-in one (PROG and ORDER)
}

export const defaultState = (): State => ({
  v: 2,
  profile: null,
  targets: { kcal: 2200, protein: 160, carbs: 220, fat: 60, fibre: 30 },
  prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: 'INR' },
  days: {},
  weights: {},
  myFoods: [],
  recent: [],
  shop: { items: [], have: {}, trim: false, checked: '2026-11-24' },
  lifts: {},
  active: null,
  prep: {},
  used: {},
});

/**
 * A saved programme made safe to use: a rotation of sessions that exist, each with a name, a focus line and
 * exercise rows of [key, sets, reps, rest seconds]. Odd rows are fixed where possible and dropped otherwise.
 * Undefined when there is no usable programme, so the built-in default applies.
 */
export function cleanProgramme(p: unknown): Programme | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const r = p as Partial<Programme>;
  if (!Array.isArray(r.order) || !r.s || typeof r.s !== 'object') return undefined;
  const s: Record<string, ProgSession> = {};
  for (const [k, v] of Object.entries(r.s)) {
    if (!k || !v || typeof v !== 'object') continue;
    const rows = Array.isArray(v.x) ? v.x : [];
    const x: Prescription[] = [];
    for (const row of rows) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || !row[0]) continue;
      const rx: Prescription = [row[0], clampInt(row[1], 1, 20, 3), String(row[2] ?? '8-12').slice(0, 20) || '8-12', clampInt(row[3], 0, 600, 90)];
      if (row[4] === 1) rx.push(1);
      x.push(rx);
    }
    s[k] = { n: String(v.n ?? '').slice(0, 40) || 'Session', t: String(v.t ?? '').slice(0, 40), x };
  }
  const order = r.order.filter((k): k is string => typeof k === 'string' && !!s[k]);
  if (!order.length) return undefined;
  return { order, s: Object.fromEntries(order.map((k) => [k, s[k]])) };
}
/** A saved programme made safe, or undefined when it is exactly the built-in one, so a later default applies. */
const ownProgramme = (p: unknown): Programme | undefined => {
  const c = cleanProgramme(p);
  return sameAsDefault(c) ? undefined : c;
};
const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

/** Fill any missing keys so older or partial saves keep working. */
export function migrate(raw: unknown): State {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<State>;
  // Saves from before version 3 came from the Adelaide app: keep them in dollars with the Adelaide starter list.
  const legacy = r.prefs?.currency == null;
  const items = Array.isArray(r.shop?.items) ? r.shop!.items : legacy ? SHOP_TEMPLATE.map((i) => ({ ...i })) : d.shop.items;
  const lifts = r.lifts && typeof r.lifts === 'object' ? r.lifts : {};
  // Finished gym workouts from before a workout carried its own list are frozen here, so editing the programme
  // later never changes what a past workout shows. They could only have come from the built-in programme.
  for (const s of Object.values(lifts)) {
    if (s && s.done && !s.plan && s.day !== 'other' && PROG[s.day]) {
      s.plan = PROG[s.day].x.map((x): Prescription => [...x]);
      s.name ??= PROG[s.day].n;
    }
  }
  return {
    ...d,
    ...r,
    v: 2,
    targets: { ...d.targets, ...(r.targets ?? {}) },
    prefs: { ...d.prefs, ...(r.prefs ?? {}), currency: r.prefs?.currency ?? (legacy ? 'AUD' : 'INR') },
    shop: { ...d.shop, ...(r.shop ?? {}), items },
    days: r.days && typeof r.days === 'object' ? r.days : {},
    weights: r.weights && typeof r.weights === 'object' ? r.weights : {},
    myFoods: Array.isArray(r.myFoods) ? r.myFoods : [],
    recent: Array.isArray(r.recent) ? r.recent : [],
    lifts,
    prep: r.prep && typeof r.prep === 'object' ? r.prep : {},
    used: r.used && typeof r.used === 'object' ? r.used : {},
    prog: ownProgramme(r.prog),
  };
}

// ---------- storage: IndexedDB with a localStorage fallback ----------
const DB_NAME = 'cutto90';
const KEY = 'state';
const LS_KEY = 'cutto90.state';

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const q = indexedDB.open(DB_NAME, 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

/** Read one value from the app's IndexedDB store (undefined when absent). */
export async function kvGet(key: string): Promise<unknown> {
  const db = await idb();
  return new Promise<unknown>((res, rej) => {
    const q = db.transaction('kv').objectStore('kv').get(key);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

/** Write one value to the app's IndexedDB store; resolves once it is stored. */
export async function kvPut(key: string, value: unknown): Promise<void> {
  const db = await idb();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
}

export async function loadState(): Promise<State> {
  try {
    const v = await kvGet(KEY);
    if (v) return migrate(v);
  } catch {
    /* fall through to localStorage */
  }
  try {
    return migrate(JSON.parse(localStorage.getItem(LS_KEY) || 'null'));
  } catch {
    return defaultState();
  }
}

/** Saves the state. Resolves false only when neither IndexedDB nor localStorage could store it. */
export async function writeState(s: State): Promise<boolean> {
  const data = JSON.parse(JSON.stringify(s));
  try {
    await kvPut(KEY, data);
    return true;
  } catch {
    /* fall back */
  }
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false; // storage unavailable: data lives for this session only
  }
}

/** Ask the browser not to evict our data under storage pressure (installed PWAs usually get this). */
export function requestPersist() {
  try {
    navigator.storage?.persist?.();
  } catch {
    /* ignore */
  }
}

export function isValidBackup(d: unknown): d is State {
  if (!d || typeof d !== 'object') return false;
  const x = d as Record<string, unknown>;
  return typeof x.days === 'object' && typeof x.weights === 'object' && 'targets' in x;
}
