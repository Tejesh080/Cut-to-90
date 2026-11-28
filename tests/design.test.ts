import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Found in the screen-by-screen check at 360 and 393 px, light and dark, 100%, 130% and 150% text (NEXT.md item 7).
// Android's text size grows fonts but not px boxes, so text in a fixed box must wrap, or size itself with --ts.
const css = readFileSync('src/styles.css', 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(sel + '{');
  expect(i, sel).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i));
};

describe('large text', () => {
  it('keeps the tab bar labels apart: they grow only a little with the text size', () => {
    expect(rule('.tabs a')).toMatch(/font-size:calc\(10\.5px \* min\(var\(--ts,1\), ?1\.15\) \/ var\(--ts,1\)\)/);
  });
  it('keeps the rest bar to two lines of text beside whole buttons', () => {
    expect(rule('.rest .rl')).toContain('-webkit-line-clamp:2');
    expect(rule('.rest .rl')).toContain('min-width:0');
    expect(rule('.rest button')).toContain('flex:none');
  });
  it('lets the weigh-in date take its own row when it does not fit', () => {
    const progress = readFileSync('src/views/progress.ts', 'utf8');
    expect(progress).toContain('<form data-form="weigh" class="wform"');
    expect(progress).not.toContain('grid-template-columns:minmax(0,1.6fr) minmax(0,1fr) auto');
    expect(rule('.wform')).toContain('flex-wrap:wrap');
  });
  it('lets a card with a long button put the button under its text', () => {
    expect(rule('.actcard')).toContain('flex-wrap:wrap');
  });
});

describe('toasts', () => {
  it('show at the top while a sheet is open, so they never cover the sheet', () => {
    expect(rule('body.locked .toast')).toMatch(/top:calc\(12px \+ var\(--safe-t\)\)/);
  });
});
