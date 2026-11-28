import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import { defaultState } from '../src/state';
import { dayButtonLabel, weekStrip } from '../src/views/todaybits';

// Speech and switch users say what they see ("tap Change"), so a button's spoken name must contain its
// visible words (WCAG 2.5.3, label in name). These read the screens' templates for any button whose
// aria-label leaves out the text shown on it.
const views = ['src/views', 'src'].flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => ({ f: `${dir}/${f}`, src: readFileSync(`${dir}/${f}`, 'utf8') })),
);

describe('label in name', () => {
  it('every labelled button with plain visible words says those words', () => {
    const bad: string[] = [];
    for (const { f, src } of views)
      for (const m of src.matchAll(/<button\b[^>]*?\saria-label="([^"]*)"[^>]*>([^<${}]*[A-Za-z][^<${}]*)<\/button>/g)) {
        const [label, shown] = [m[1].toLowerCase(), m[2].trim().toLowerCase()];
        if (!label.includes(shown)) bad.push(`${f}: "${m[2].trim()}" is read as "${m[1]}"`);
      }
    expect(bad).toEqual([]);
  });
});

describe('week strip', () => {
  beforeEach(() => setState(defaultState()));
  it('reads each day by the number shown on it, then what was eaten', () => {
    const days = weekStrip('2026-11-28');
    for (const w of days) expect(dayButtonLabel(w)).toMatch(new RegExp(`^${w.day} Nov, `));
    expect(dayButtonLabel(days[0])).toBe('22 Nov, nothing logged');
    expect(dayButtonLabel(days[6])).toBe('28 Nov, today, 0 kcal');
  });
});

describe('contrast', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('darkens the small coloured nutrient chips so 11 px text stays readable', () => {
    for (const k of ['p', 'c', 'f', 'fi', 'su', 'sf']) {
      const rule = css.match(new RegExp(`\\.pcf \\.${k}\\{color:([^;]+);`))![1];
      expect(rule, k).toMatch(/^color-mix\(in srgb,var\(--[a-z]+\) \d+%,var\(--ink\)\)$/);
    }
  });
});

describe('sheets and the screen behind them', () => {
  it('names every part of the screen behind a sheet', async () => {
    const { BEHIND_SHEET } = await import('../src/app');
    const html = readFileSync('index.html', 'utf8');
    expect(BEHIND_SHEET).toEqual(['header', '#view', '.tabs', '.fab', '#restbar']);
    expect(html).toContain('<main id="view">');
    expect(html).toContain('<nav class="tabs');
    expect(html).toContain('<button class="fab"');
    expect(html).toContain('<div id="restbar">');
  });

  it('makes the screen behind inert while a sheet is open, and lets it go again', async () => {
    const { setBehindInert } = await import('../src/app');
    const els = new Map<string, { inert: boolean }>();
    const doc = { querySelectorAll: (sel: string) => sel.split(',').map((s) => els.get(s.trim()) ?? els.set(s.trim(), { inert: false }).get(s.trim())!) };
    setBehindInert(true, doc as unknown as Document);
    expect([...els.values()].every((e) => e.inert)).toBe(true);
    expect(els.size).toBe(5);
    setBehindInert(false, doc as unknown as Document);
    expect([...els.values()].some((e) => e.inert)).toBe(false);
  });
});
