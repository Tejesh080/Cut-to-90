import type { RemindPrefs } from './reminders';
import type { Food } from './foods';
import type { NKey, NVec, Profile, Targets } from './nutrients';
import { SHOP_TEMPLATE, type ShopItem } from './data/shop';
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
/** st: steps counted or typed for the day. steps: the old yes or no tick from before counts existed. */
export interface DayLog { e: Entry[]; st?: number; steps?: 0 | 1; hide?: Partial<Record<Slot, 1>> }
export interface SetRow { kg: number | ''; r: number | ''; ok: 0 | 1 }
/** plan: this workout's own exercises as [exercise, sets, reps, rest seconds], once it was changed from the programme.
 * name, min: another activity (day "other"): what it was and for how many minutes. */
export interface Session { id: string; day: string; date: string; ex: Record<string, SetRow[]>; plan?: [string, number, string, number][]; name?: string; min?: number; t0: number; t1?: number; done: 0 | 1 }

export interface State {
  v: 2;
  profile: Profile | null;
  targets: Targets;
  prefs: { plan: boolean; gymDays: number[]; haptics: boolean; currency: 'INR' | 'AUD'; crash?: boolean; adjusted?: string; remind?: RemindPrefs; stepGoal?: number; health?: boolean }; // crash: undefined means on. adjusted: when the weekly check-in last changed the calorie target. health: steps are read from Health Connect
  days: Record<string, DayLog>;
  weights: Record<string, number>;
  myFoods: Food[];
  recent: Food[];
  shop: { items: ShopItem[]; have: Record<string, 1>; trim: boolean; checked: string };
  lifts: Record<string, Session>;
  active: string | null;
  prep: Record<string, Record<number, 1>>;
  used: Used; // how often each food was logged, the amount last time and when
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

/** Fill any missing keys so older or partial saves keep working. */
export function migrate(raw: unknown): State {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<State>;
  // Saves from before version 3 came from the Adelaide app: keep them in dollars with the Adelaide starter list.
  const legacy = r.prefs?.currency == null;
  const items = Array.isArray(r.shop?.items) ? r.shop!.items : legacy ? SHOP_TEMPLATE.map((i) => ({ ...i })) : d.shop.items;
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
    lifts: r.lifts && typeof r.lifts === 'object' ? r.lifts : {},
    prep: r.prep && typeof r.prep === 'object' ? r.prep : {},
    used: r.used && typeof r.used === 'object' ? r.used : {},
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
