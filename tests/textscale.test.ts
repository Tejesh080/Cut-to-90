import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyTextScale, textScaleFrom } from '../src/textscale';

describe('text scale from the phone setting', () => {
  it('is 1 at the normal size', () => {
    expect(textScaleFrom(15)).toBe(1);
  });
  it('reads larger system text from the body font size', () => {
    expect(textScaleFrom(19.5)).toBe(1.3);
    expect(textScaleFrom(17.25)).toBe(1.15);
  });
  it('never goes below 1 or above 2', () => {
    expect(textScaleFrom(12.75)).toBe(1);
    expect(textScaleFrom(45)).toBe(2);
  });
  it('falls back to 1 when the size is unknown', () => {
    expect(textScaleFrom(NaN)).toBe(1);
    expect(textScaleFrom(0)).toBe(1);
  });
});

describe('the large text mark on the page', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Runs applyTextScale() on a stand-in page whose body font is `px`, and returns the root's --ts and classes. */
  function apply(px: number, classes = new Set<string>()) {
    const props: Record<string, string> = {};
    const root = { style: { setProperty: (k: string, v: string) => (props[k] = v) }, classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) } };
    vi.stubGlobal('document', { body: {}, documentElement: root });
    vi.stubGlobal('getComputedStyle', () => ({ fontSize: `${px}px` }));
    applyTextScale();
    return { ts: props['--ts'], classes };
  }
  it('marks text at 1.3 times and more, so a fixed bar can give its label a row of its own', () => {
    expect(apply(22.5)).toEqual({ ts: '1.5', classes: new Set(['bigtext']) });
    expect(apply(19.5).classes.has('bigtext')).toBe(true);
  });
  it('leaves normal and slightly larger text unmarked, and drops the mark when the phone goes back', () => {
    expect(apply(15).classes.has('bigtext')).toBe(false);
    expect(apply(17.25).classes.has('bigtext')).toBe(false);
    expect(apply(15, new Set(['bigtext'])).classes.has('bigtext')).toBe(false);
  });
});

describe('big numbers in a row of three', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  it('grow only a little with the phone text size, so "14,403" fits a third of the sheet', () => {
    // The workout summary (finish sheet and a past workout) puts three numbers side by side and keeps each on one line.
    const rule = css.match(/\.dstats b\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/font-size:calc\(var\(--fs-tile\) \* min\(var\(--ts,1\), ?1\.15\) \/ var\(--ts,1\)\)/);
    // A long number shrinks to its column: each column is a size container and the number is at most 29% of it.
    expect(rule).toMatch(/font-size:min\(calc\(var\(--fs-tile\)[^;]*, 29cqi\)/);
    expect(css).toMatch(/\.dstats>div\{container-type:inline-size/);
  });
});
