import { search, forGrams, type Food } from './foods';
import { NKEYS, val, type NVec } from './nutrients';
import { sanitizeReply, type AiItem, type AiReply } from '../supabase/functions/ai-food/sanitize';

// AI food logging, app side. The AI names the foods and portions; nutrients come from our own food database
// wherever a sensible match exists, and from the AI's estimate only when nothing matches.

export type { AiItem } from '../supabase/functions/ai-food/sanitize';
export interface AiResult extends AiReply {
  left?: number; // AI logs left today
  sample?: boolean; // a built-in sample answer, not a real one
}
export class AiError extends Error {
  constructor(
    public code: 'signin' | 'pro' | 'limit' | 'off' | 'input' | 'provider' | 'network' | 'server',
    message: string,
  ) {
    super(message);
  }
}
export type AiTransport = (input: { text?: string; image?: string }) => Promise<AiResult>;

// ---------- availability ----------
/** Built with VITE_AI_DEMO=1 the Pro tiles open AI logging with sample answers, to try the screens before launch. */
export const AI_DEMO = (import.meta.env?.VITE_AI_DEMO as string | undefined) === '1';
let transport: AiTransport | null = AI_DEMO ? demoTransport : null;
/** Sign-in and Play Billing set this once they exist; until then AI logging stays off (or in demo mode). */
export const setAiTransport = (t: AiTransport | null) => {
  transport = t;
};
/** Back to how the app was built: off, or sample answers in a demo build. */
export const resetAiTransport = () => {
  transport = AI_DEMO ? demoTransport : null;
};
export const aiReady = () => transport !== null;
export async function askAi(input: { text?: string; image?: string }): Promise<AiResult> {
  if (!transport) throw new AiError('off', 'AI logging is coming with Cut to 90 Pro');
  return transport(input);
}

/** One request to the ai-food Edge Function with the given headers, turned into a result or a clear error. */
async function post(fnUrl: string, headers: Record<string, string>, input: { text?: string; image?: string }, fetcher: typeof fetch): Promise<AiResult> {
  let res: Response;
  try {
    res = await fetcher(fnUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(input) });
  } catch {
    throw new AiError('network', "You're offline. Search or quick add works without a connection.");
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const code = (body?.error as AiError['code']) ?? 'server';
    throw new AiError(code, String(body?.message ?? 'Something went wrong. Try again.'));
  }
  const clean = sanitizeReply(body);
  if (!clean) throw new AiError('provider', "Couldn't read that meal right now. Try again, or search instead.");
  return { ...clean, left: typeof body?.left === 'number' ? body.left : undefined };
}

/** Talks to the ai-food Edge Function. `token` gives the signed-in user's access token. */
export function httpTransport(fnUrl: string, token: () => Promise<string | null>, fetcher: typeof fetch = fetch): AiTransport {
  return async (input) => {
    const t = await token();
    if (!t) throw new AiError('signin', 'Sign in to use AI logging');
    return post(fnUrl, { Authorization: `Bearer ${t}` }, input, fetcher);
  };
}

/**
 * Talks to the ai-food Edge Function as a tester, before sign-in exists: the project's public key gets the
 * request through the gateway and the tester code, checked on the server, stands in for a signed-in Pro user.
 */
export function testerTransport(fnUrl: string, anonKey: string, code: string, fetcher: typeof fetch = fetch): AiTransport {
  return (input) => post(fnUrl, { Authorization: `Bearer ${anonKey}`, apikey: anonKey, 'x-tester-code': code }, input, fetcher);
}

// ---------- matching to our database ----------
const per100 = (it: AiItem) => (it.kcal / it.grams) * 100;

const STOP = new Set(['with', 'and', 'the', 'of', 'in', 'a', 'plain', 'home', 'style', 'fresh', 'homemade']);
/** Words that say how a dish is made rather than what it is; tried last. */
const GENERIC = new Set(['masala', 'curry', 'sabzi', 'sabji', 'subzi', 'fry', 'gravy', 'rice', 'roti', 'dal', 'tadka', 'butter', 'sauce', 'bowl', 'salad', 'mix', 'special', 'dry']);
const within = (k: number, want: number, lo: number, hi: number) => k > 0 && (want <= 0 || (k / want >= lo && k / want <= hi));

/**
 * The database food for an AI item. First the whole query (and the item's name): the best-ranked hit whose
 * energy density is believable next to the AI's estimate, so "dal" never becomes dry lentils at 350 kcal per
 * 100 g. If the whole query finds nothing, each word on its own, keeping the hit closest to the estimate
 * within a tighter range, telling words before generic ones (so "paneer butter masala" finds a paneer curry, not
 * plain paneer). Null when none fits.
 */
export function matchFood(it: AiItem, extra: Food[] = []): Food | null {
  const want = per100(it);
  const kcal = (f: Food) => val(f.v, 'kcal');
  for (const q of [it.search, it.name.toLowerCase()]) {
    if (!q) continue;
    const hit = search(q, extra, [], 8)
      .slice(0, 6)
      .find((f) => within(kcal(f), want, 0.6, 1.7));
    if (hit) return hit;
  }
  const words = [...new Set(it.search.split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)))];
  if (words.length < 2) return null;
  // The telling word comes first: "jeera" in "jeera rice", "paneer" in "paneer butter masala".
  const ordered = [...words.filter((w) => !GENERIC.has(w)), ...words.filter((w) => GENERIC.has(w))];
  for (const w of ordered) {
    const hits = search(w, extra, [], 8);
    let best: Food | null = null,
      bestGap = Infinity;
    for (const f of hits.slice(0, 6)) {
      if (!within(kcal(f), want, 0.7, 1.4)) continue;
      // Closest energy density wins, with a head start for foods that carry the word in their name.
      const gap = Math.abs(Math.log(kcal(f) / want)) + (f.name.toLowerCase().includes(w) ? 0 : 0.25);
      if (gap < bestGap) [best, bestGap] = [f, gap];
    }
    if (best) return best;
  }
  return null;
}

/** Nutrients for `grams` of an item: from the matched food when there is one, else scaled from the AI estimate. */
export function itemVec(it: AiItem, food: Food | null, grams: number): NVec {
  if (food) return forGrams(food, grams);
  const v = NKEYS.map(() => null) as NVec;
  const f = grams / it.grams;
  v[NKEYS.indexOf('kcal')] = Math.round(it.kcal * f);
  v[NKEYS.indexOf('protein')] = Math.round(it.protein * f * 10) / 10;
  v[NKEYS.indexOf('carbs')] = Math.round(it.carbs * f * 10) / 10;
  v[NKEYS.indexOf('fat')] = Math.round(it.fat * f * 10) / 10;
  return v;
}

/** Step size for the portion buttons: about a tenth of the portion, in round grams. */
export const gramStep = (g: number) => (g <= 30 ? 5 : g <= 120 ? 10 : g <= 400 ? 25 : 50);

// ---------- photos ----------
/** Shrinks a photo to at most `max` px on the long side as a JPEG data URL, so uploads stay small and fast. */
export async function photoToDataUrl(file: Blob, max = 1024, quality = 0.8): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL('image/jpeg', quality);
}

// ---------- sample answers (demo builds only) ----------
async function demoTransport(input: { text?: string; image?: string }): Promise<AiResult> {
  await new Promise((r) => setTimeout(r, 1400));
  const t = (input.text ?? '').toLowerCase();
  const items: AiItem[] =
    input.image || /roti|dal|rice|thali/.test(t) || !t
      ? [
          { name: 'Roti', search: 'roti', portion: '2 rotis', grams: 80, kcal: 240, protein: 7, carbs: 40, fat: 6, confidence: 'high' },
          { name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8, confidence: 'medium' },
          { name: 'Jeera rice', search: 'jeera rice', portion: '1 cup', grams: 150, kcal: 250, protein: 4, carbs: 45, fat: 6, confidence: 'medium' },
          { name: 'Cucumber raita', search: 'raita', portion: 'Half a bowl', grams: 100, kcal: 60, protein: 3, carbs: 5, fat: 3, confidence: 'high' },
        ]
      : [{ name: t.slice(0, 40), search: t.split(/\s+/).slice(0, 3).join(' '), portion: '1 serving', grams: 200, kcal: 300, protein: 12, carbs: 35, fat: 12, confidence: 'low' }];
  return { items, note: input.image ? 'Oil in the dal is hard to see, so it may be a little higher.' : '', left: 27, sample: true };
}
