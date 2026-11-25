import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

describe('Pro promises match the server', () => {
  it('advertises the same daily AI cap the Edge Function enforces by default', () => {
    const server = /AI_DAILY_CAP'\) \?\? (\d+)/.exec(read('supabase/functions/ai-food/index.ts'))![1];
    const app = /PRO_DAILY_AI = (\d+)/.exec(read('src/views/pro.ts'))![1];
    expect(app).toBe(server);
  });
  it('shows the same price in Settings and the Pro sheet', () => {
    const price = /PRO_PRICE = '(₹\d+)'/.exec(read('src/views/pro.ts'))![1];
    expect(read('src/views/settings.ts')).toContain(`${price} a month`);
  });
});
