import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { amountSaid, amountStep, portionCount, rewriteQuery, search, setDB } from '../src/foods';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));
const top = (q: string) => search(q)[0]?.name ?? '(nothing)';

describe('everyday words find the food', () => {
  it('understands words the database spells another way', () => {
    expect(top('donut')).toMatch(/doughnut/i);
    expect(top('donuts')).toMatch(/doughnut/i);
    expect(top('icecream')).toMatch(/ice cream/i);
    expect(top('weetbix')).toMatch(/weetabix/i);
    expect(top('vegemite')).toMatch(/yeast extract/i);
  });

  it('understands cafe and takeaway names', () => {
    expect(top('flat white')).toMatch(/latte/i);
    expect(top('long black')).toMatch(/coffee, brewed/i);
    expect(top('black coffee')).toMatch(/coffee, brewed/i);
    expect(top('hot chips')).toMatch(/french fries/i);
    expect(top('chicken schnitzel')).toMatch(/chicken.*breaded/i);
  });

  it('finds french fries for "fries" instead of anything that starts with "fr"', () => {
    expect(top('fries')).toMatch(/french fries/i);
    expect(top('french fries')).toMatch(/french fries/i);
  });

  it('leaves other searches alone', () => {
    expect(rewriteQuery('french toast')).toBe('french toast');
    expect(rewriteQuery('fried rice')).toBe('fried rice');
    expect(rewriteQuery('Flat  White, large')).toBe('latte large');
    expect(top('french toast')).toMatch(/french toast/i);
    expect(top('roti')).toMatch(/roti/i);
  });
});

describe('short plurals', () => {
  it('keeps enough of a short word to mean something', async () => {
    const { stem } = await import('../src/foods');
    expect(stem('fries')).toBe('frie'); // not "fr", which matched free, fresh, french and fried
    expect(stem('pies')).toBe('pie'); // not "p"
    expect(stem('berries')).toBe('berr');
    expect(stem('curries')).toBe('curr');
    expect(stem('eggs')).toBe('egg');
    expect(top('pies')).toMatch(/pie/i);
  });
});

describe('near-identical rows', () => {
  it('shows one "eaten out" version of a food, not one for every kind of place', () => {
    const names = search('chicken tenders').map((f) => f.name);
    const out = names.filter((n) => /^Chicken tenders or strips, breaded, from (fast food|restaurant|school lunch|other sources)$/.test(n));
    expect(out).toHaveLength(1);
    expect(names).toContain('Chicken tenders or strips, breaded, from frozen');
  });

  it('keeps every version when the search names the place', () => {
    const names = search('chicken tenders restaurant').map((f) => f.name);
    expect(names).toContain('Chicken tenders or strips, breaded, from restaurant');
  });
});

describe('foods you have logged come first', () => {
  it('ranks a food logged many times above never-eaten rows, and changes nothing without the map', () => {
    const base = search('chicken', [], [], 40);
    const pick = base[10];
    expect(base[0].id).not.toBe(pick.id);
    const used = { [String(pick.id)]: [13, 150, Date.now()] as [number, number, number] };
    expect(search('chicken', [], [], 40, used)[0].id).toBe(pick.id);
    expect(search('chicken', [], [], 40).map((f) => f.id)).toEqual(base.map((f) => f.id));
  });
});

describe('counting in pieces', () => {
  const roti = { portions: [['1 chapati', 36]] as [string, number][] };
  it('says how many pieces an amount is', () => {
    expect(portionCount(roti, 72)).toEqual({ n: 2, label: 'chapati' });
    expect(portionCount(roti, 108.4)).toEqual({ n: 3, label: 'chapati' });
    expect(portionCount({ portions: [['1 bowl (150 g)', 150]] }, 300)).toEqual({ n: 2, label: 'bowl' });
  });
  it('leaves a single portion, a miss and a huge count alone', () => {
    expect(portionCount(roti, 36)).toBeNull();
    expect(portionCount(roti, 80)).toBeNull();
    expect(portionCount(roti, 36 * 21)).toBeNull();
    expect(portionCount({ portions: [] }, 72)).toBeNull();
  });
  it('counts small pieces only when the amount is close to a whole number of them', () => {
    const almond = { portions: [['1 almond', 1.2]] as [string, number][] };
    expect(portionCount(almond, 12)).toEqual({ n: 10, label: 'almond' });
    expect(portionCount(almond, 10)).toBeNull();
  });
  it('words an amount for the list', () => {
    expect(amountSaid(roti, 72)).toBe('2 × chapati (72 g)');
    expect(amountSaid(roti, 80)).toBe('80 g');
  });
  it('steps by the portion only while the amount is a whole number of them', () => {
    expect(amountStep(roti, 72)).toBe(36);
    expect(amountStep(roti, 36)).toBe(36);
    expect(amountStep(roti, 80)).toBe(10);
  });
});
