import { describe, expect, it } from 'vitest';
import { tabTapPlan } from '../src/views/todaybits';

const T = '2026-12-10';
describe('tapping a tab link', () => {
  it('scrolls to the top when it is the current tab', () => {
    expect(tabTapPlan('train', 'train', T, T)).toEqual({ scroll: true, resetDay: false });
    expect(tabTapPlan('settings', 'settings', T, T)).toEqual({ scroll: true, resetDay: false });
  });
  it('does nothing special for another tab', () => {
    expect(tabTapPlan('train', 'today', T, T)).toEqual({ scroll: false, resetDay: false });
    expect(tabTapPlan('today', 'train', '2026-12-09', T)).toEqual({ scroll: false, resetDay: false });
  });
  it('goes back to today when Today shows another day', () => {
    expect(tabTapPlan('today', 'today', '2026-12-09', T)).toEqual({ scroll: true, resetDay: true });
    expect(tabTapPlan('today', 'today', T, T)).toEqual({ scroll: true, resetDay: false });
  });
});
