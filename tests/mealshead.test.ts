import { describe, expect, it } from 'vitest';
import { PLAN, planFactorFor, planSubtitle } from '../src/data/plan';

// The meal plan screen must only say the plan is scaled to the calorie target when it is: the Indian plans are
// scaled to the target, the dollar plan is a fixed week.
describe('meal plan subtitle', () => {
  it('says an Indian plan is scaled to the target', () => {
    expect(planSubtitle(2240, 'INR')).toBe('Scaled to 2,240 kcal a day');
  });
  it('does not say the dollar plan is scaled, because it is not', () => {
    expect(planFactorFor(PLAN[0], 2240, 'AUD')).toBe(1);
    expect(planSubtitle(2240, 'AUD')).not.toMatch(/scaled/i);
    expect(planSubtitle(2240, 'AUD')).toBe('A week of meal ideas');
  });
});
