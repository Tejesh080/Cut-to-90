import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { defaultState, kvPut, loadState, writeState } from '../src/state';
import { emptyMeta, type SyncMeta } from '../src/sync/engine';
import { loadBackup, loadMeta, saveBackup, saveMeta } from '../src/sync/store';

beforeEach(() => {
  // A fresh, empty browser database for every test.
  globalThis.indexedDB = new IDBFactory();
});

const meta = (): SyncMeta => ({
  cursor: 42,
  outbox: [{ kind: 'entry', id: 'e1', data: { day: '2026-11-25', name: 'Dal' } }, { kind: 'weight', id: '2026-11-24', deleted: true }],
  base: { 'entry/e1': 'abc', 'profile/targets': 'def' },
  started: true,
});

describe('sync progress on the phone', () => {
  it('starts fresh when nothing was saved yet', async () => {
    expect(await loadMeta()).toEqual(emptyMeta());
  });

  it('keeps the cursor, outbox, hashes and started flag between app starts', async () => {
    await saveMeta(meta());
    expect(await loadMeta()).toEqual(meta());
  });

  it.each([
    ['a string', 'oops'],
    ['a missing outbox', { cursor: 1, base: {}, started: true }],
    ['a negative cursor', { ...meta(), cursor: -1 }],
    ['an outbox entry without a kind', { ...meta(), outbox: [{ id: 'x' }] }],
    ['hashes that are not text', { ...meta(), base: { 'entry/e1': 5 } }],
  ])('starts fresh instead of failing when the saved progress has %s', async (_, bad) => {
    await kvPut('sync', bad);
    expect(await loadMeta()).toEqual(emptyMeta());
  });

  it('does not touch the app data', async () => {
    const s = defaultState();
    s.weights['2026-11-25'] = 91.4;
    await writeState(s);
    await saveMeta(meta());
    expect((await loadState()).weights).toEqual({ '2026-11-25': 91.4 });
  });
});

describe('backup before the first sync', () => {
  it('has no backup until one is made', async () => {
    expect(await loadBackup()).toBeNull();
  });

  it('keeps a full copy of the data with the time it was made', async () => {
    const s = defaultState();
    s.weights['2026-11-25'] = 91.4;
    await saveBackup(s, 1764000000000);
    const b = await loadBackup();
    expect(b?.at).toBe(1764000000000);
    expect(b?.state.weights).toEqual({ '2026-11-25': 91.4 });
  });

  it('later changes to the data do not change the backup', async () => {
    const s = defaultState();
    await saveBackup(s, 1);
    s.weights['2026-11-25'] = 80;
    expect((await loadBackup())?.state.weights).toEqual({});
  });
});
