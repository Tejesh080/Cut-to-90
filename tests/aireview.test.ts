// Fixes from Factory's review of the AI food logging (27 November 2026).
import { describe, expect, it } from 'vitest';
import { MAX_TEXT, SYSTEM_PROMPT, checkInput, lookupBody, readMeal, type AiBody } from '../supabase/functions/ai-food/sanitize';
import { fitSaid, httpTransport, AiError } from '../src/ai';

const ENVY = { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 };
const est = (o: object = {}) => ({ name: 'Tiramisu', search: 'tiramisu', portion: '200 g', grams: 200, kcal: 620, protein: 9, carbs: 60, fat: 38, from: 'estimate', packaged: true, confidence: 'medium', ...o });
const meal = (items: object[], note = '') => JSON.stringify({ items, note });
const found = (o: object = {}) => JSON.stringify({ found: true, name: 'Food Envy Tiramisu', per100: ENVY, url: 'https://cals.com.au/x', ...o });

describe('"Check again" with a long description', () => {
  it('keeps the correction whole and shortens the description so the server takes it', () => {
    const said = fitSaid('x'.repeat(500), 'It was the whole 415 g pack');
    expect(said.length).toBeLessThanOrEqual(MAX_TEXT);
    expect(said.endsWith('. It was the whole 415 g pack')).toBe(true);
    expect(checkInput({ text: said })).toBeNull();
    expect(fitSaid('2 rotis', '')).toBe('2 rotis');
  });
});

describe('each online lookup', () => {
  it('is told this food’s own amount, with the meal only as context', () => {
    const b = lookupBody('Coke', '330 ml can (330 g)', 'half a pack of Parle-G and a 330 ml can of Coke');
    expect(b.messages[1].content).toBe('Product: Coke. Amount eaten: 330 ml can (330 g). The whole meal, for context only: half a pack of Parle-G and a 330 ml can of Coke');
  });

  it('keeps the amount flagged when the page did not say how much was eaten', async () => {
    const r = (await readMeal('Aldi tiramisu', undefined, async (b: AiBody) => (b.tools ? found({ grams: null }) : meal([est()]))))!;
    expect(r.items[0]).toMatchObject({ from: 'web', confidence: 'medium' });
    const s = (await readMeal('Aldi tiramisu 200 g', undefined, async (b: AiBody) => (b.tools ? found({ grams: 200 }) : meal([est()]))))!;
    expect(s.items[0].confidence).toBe('high');
  });

  it('clears only the label hint, never a warning about another food', async () => {
    const call = (note: string) => async (b: AiBody) => (b.tools ? found({ grams: 200 }) : meal([est(), est({ name: 'Dal', packaged: false })], note));
    expect((await readMeal('x', undefined, call('A photo of the label gives the exact numbers.')))!.note).toBe('');
    expect((await readMeal('x', undefined, call('The dal may have more oil than it looks.')))!.note).toBe('The dal may have more oil than it looks.');
  });

  it('carries portion numbers worked out from the page, not the old guess', async () => {
    const r = (await readMeal('x', undefined, async (b: AiBody) => (b.tools ? found({ grams: 200 }) : meal([est()]))))!;
    expect(r.items[0]).toMatchObject({ kcal: 536, protein: 7.8, carbs: 68, fat: 22, sodium: 140 });
  });
});

describe('labels printed in kJ only', () => {
  it('tells the meal model to divide kJ by 4.184', () => {
    expect(SYSTEM_PROMPT).toMatch(/only kJ is printed, divide by 4\.184/);
  });
});

describe('a request that never comes back', () => {
  it('gives up after a while with the offline message instead of spinning forever', async () => {
    let signal: AbortSignal | undefined;
    const fetcher = (async (_u: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      throw new DOMException('timed out', 'TimeoutError');
    }) as unknown as typeof fetch;
    const t = httpTransport('https://x/fn', async () => 'tok', fetcher);
    await expect(t({ text: 'dal' })).rejects.toBeInstanceOf(AiError);
    expect(signal).toBeDefined();
  });
});
