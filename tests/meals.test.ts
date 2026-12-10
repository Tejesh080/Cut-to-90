import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setState } from '../src/app';
import { defaultState } from '../src/state';
import { INDIAN_PREP, PREP } from '../src/data/plan';

async function views() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return { ...(await import('../src/views/meals')), ...(await import('../src/views/today')), ...(await import('../src/views/micro')) };
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('Meals text', () => {
  it('uses short words for the switch, the intro and the numbers', async () => {
    const { vMeals } = await views();
    const html = vMeals();
    expect(html).toContain('Show meal plan on Today');
    expect(html).toContain('Veg plan. Ideas, not rules.');
    expect(html).toMatch(/<div class="mn"><b>[\d,]+<span class="sbu"> kcal<\/span><\/b><small class="mp">\d+ g protein<\/small><\/div>/);
    expect(html).toContain('class="sbg c2"');
    expect(html).toMatch(/This week: [\d,]+ to [\d,]+ kcal and \d+ to \d+ g protein a day, sized for your [\d,]+ kcal target\./);
    expect(html).toContain('General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.');
    expect(html).toContain('Sunday prep (45 min)');
    for (const old of ['Suggest on Today', 'Log it, swap it or hide it on Today', 'Suggestions, not rules. Log what you actually eat.', 'Vitamins and minerals for this day', 'Indian Nutrient Databank', 'meal template']) expect(html).not.toContain(old);
  });
  it('says which nutrients a food list can only estimate, in short lines', async () => {
    const { microRows } = await views();
    const { zero, I } = await import('../src/nutrients');
    const v = zero();
    v[I.vitB12] = 1;
    const m = microRows(v, new Set(['vitB12' as const]))!;
    expect(m.note).toContain('Targets: ICMR-NIN 2020 for your age and sex.');
    expect(m.note).toContain('At least: some foods have no data, so the real amount is higher.');
    expect(m.note).toContain('Indian recipes have no B12, sugar or omega-3 data.');
    expect(m.note).not.toContain('Green means');
  });
  it('keeps the prep ticks to a short line each', () => {
    for (const list of [PREP, ...Object.values(INDIAN_PREP)]) for (const p of list) expect(p.split(' ').length, p).toBeLessThanOrEqual(10);
  });
});
