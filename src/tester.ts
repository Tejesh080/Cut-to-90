import { resetAiTransport, setAiTransport, testerTransport } from './ai';
import { AI_FN, SUPABASE_ANON } from './config';
import { kvGet, kvPut } from './state';

// A tester code turns on AI logging on this phone before sign-in and billing exist. The code is checked by the
// server on every request. It is kept apart from the app's saved data, so it never ends up in a backup file.

const KEY = 'tester';
let on = false;
/** Whether AI logging is on through a tester code on this phone. */
export const testerOn = () => on;

function apply(code: string) {
  on = !!code;
  if (code) setAiTransport(testerTransport(AI_FN, SUPABASE_ANON, code));
  else resetAiTransport();
}

/** At start-up: turn AI logging on if a tester code was saved earlier. */
export async function loadTester() {
  try {
    const c = await kvGet(KEY);
    if (typeof c === 'string' && c) apply(c);
  } catch {
    /* no storage: stay off */
  }
}

/**
 * Asks the server whether a tester code is right, without using up an AI log: an empty request is refused
 * for a wrong code before anything else, and for being empty when the code is right.
 */
export async function checkTester(code: string, fetcher: typeof fetch = fetch, fnUrl = AI_FN, anonKey = SUPABASE_ANON): Promise<'ok' | 'wrong' | 'offline'> {
  try {
    const res = await fetcher(fnUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anonKey}`, apikey: anonKey, 'x-tester-code': code }, body: '{}' });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return res.status === 400 && body?.error === 'input' ? 'ok' : 'wrong';
  } catch {
    return 'offline';
  }
}

/** Saves a tester code and turns AI logging on, or clears it with an empty code. */
export async function setTester(code: string) {
  await kvPut(KEY, code);
  apply(code);
}
