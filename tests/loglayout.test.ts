import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, type Entry } from '../src/state';
import { addDays, today } from '../src/util';
import { NKEYS } from '../src/nutrients';

// Opening a sheet draws into the page, which a test has none of.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' ? () => {} : t[k as string]) });
});

// The food views register page listeners when loaded, so give them a page to register on.
let mod: typeof import('../src/views/food');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
  mod = await import('../src/views/food');
});
beforeEach(() => setState(defaultState()));

const entry = (id: string, slot: Entry['slot'], t: number): Entry => ({ id, slot, name: id, fid: null, g: 100, v: NKEYS.map(() => 2), t });

describe('the log sheet', () => {
  it('puts the other ways to add on one scrolling line of chips', () => {
    const { body } = mod.foodSheet();
    expect(body).toContain('class="chips tools"');
    expect(body).toContain('aria-label="Other ways to add"');
    expect(body).not.toContain('class="ghost sm"');
  });

  it("offers yesterday's meal as the first row of a food card, not a pill above it", () => {
    const y = addDays(today(), -1);
    S.days[y] = { e: [entry('Dal', 'd', new Date(`${y}T19:00:00`).getTime()), entry('Roti', 'd', new Date(`${y}T19:05:00`).getTime())] } as never;
    mod.openLog('d');
    const { body } = mod.foodSheet();
    expect(body).not.toContain('class="fcopy"');
    const res = body.indexOf('<div class="res">');
    expect(res).toBeGreaterThan(-1);
    expect(body.indexOf('data-act="fcopy"')).toBeGreaterThan(res);
    expect(body).toContain('2 foods');
  });

  it('closes the keyboard on the Search key in the food and ingredient boxes only', () => {
    expect(mod.closesKeyboardOn('Enter', 'fq')).toBe(true);
    expect(mod.closesKeyboardOn('Enter', 'fq', true)).toBe(false);
    expect(mod.closesKeyboardOn('Enter', 'rq')).toBe(true);
    expect(mod.closesKeyboardOn('a', 'fq')).toBe(false);
    expect(mod.closesKeyboardOn('Enter', 'fg')).toBe(false);
  });
});
