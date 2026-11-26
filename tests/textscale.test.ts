import { describe, expect, it } from 'vitest';
import { textScaleFrom } from '../src/textscale';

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
