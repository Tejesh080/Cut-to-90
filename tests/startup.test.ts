import { describe, expect, it, vi } from 'vitest';

// The phone can hide the app, or bring it back, in the moment between start-up and the saved data being read.
describe('before the saved data has loaded', () => {
  it('saving does nothing and does not fail', async () => {
    vi.resetModules();
    const { flushSave } = await import('../src/app');
    await expect(flushSave()).resolves.toBe(true);
  });
  it('reading steps from the phone does nothing and does not fail', async () => {
    vi.resetModules();
    const { syncSteps } = await import('../src/views/steps');
    await expect(syncSteps()).resolves.toBeUndefined();
  });
});
