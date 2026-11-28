import { describe, expect, it } from 'vitest';
import { defaultState, type State } from '../src/state';
import { applyRecord, diffRecords, toRecords, type Op } from '../src/sync/records';
import { SyncEngine, emptyMeta, type PulledRow, type PushedRow, type SyncServer } from '../src/sync/engine';

/** In-memory stand-in for sync_push / sync_pull with the same rules as the SQL migration. */
class FakeServer implements SyncServer {
  rows = new Map<string, PulledRow>();
  rev = 0;
  failNext = 0;
  pushCalls = 0;
  async push(ops: Op[]): Promise<PushedRow[]> {
    this.pushCalls++;
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('network down');
    }
    if (ops.length > 500) throw new Error('at most 500 changes per batch');
    return ops.map((op) => {
      const key = `${op.kind}/${op.id}`;
      const old = this.rows.get(key);
      if (!old?.deleted) this.rows.set(key, { kind: op.kind, id: op.id, data: op.deleted ? null : op.data!, rev: ++this.rev, deleted: !!op.deleted });
      const row = this.rows.get(key)!;
      return { kind: row.kind, id: row.id, rev: row.rev, deleted: row.deleted };
    });
  }
  async pull(afterRev: number, limit: number): Promise<PulledRow[]> {
    return [...this.rows.values()].filter((r) => r.rev > afterRev).sort((a, b) => a.rev - b.rev).slice(0, limit);
  }
  live() {
    return [...this.rows.values()].filter((r) => !r.deleted);
  }
}

const entry = (id: string, kcal: number, g = 100) => ({ id, slot: 'b' as const, name: 'Dal', fid: 'i-1', g, v: [kcal, 5], t: 1 });

function sampleState(): State {
  const s = defaultState();
  s.profile = { sex: 'f', age: 34, heightCm: 160, startKg: 72, goalKg: 62, activity: 1.375, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 1500, protein: 120, carbs: 150, fat: 42, fibre: 25 };
  s.days['2026-11-24'] = { e: [entry('a1', 300), entry('a2', 150)], hide: { s: 1 } };
  s.days['2026-11-25'] = { e: [entry('b1', 420)], steps: 1 };
  s.weights = { '2026-11-24': 71.6, '2026-11-25': 71.4 };
  s.lifts = {
    w1: { id: 'w1', day: 'A', date: '2026-11-24', ex: { squat: [{ kg: 40, r: 8, ok: 1 }] }, t0: 1, t1: 2, done: 1 },
    w2: { id: 'w2', day: 'B', date: '2026-11-25', ex: {}, t0: 3, done: 0 },
  };
  s.active = 'w2';
  s.myFoods = [{ id: 'u-1', name: 'Mum\'s poha', src: 'u', v: [180, 4], portions: [] }];
  s.shop = { items: [{ id: 'atta', name: 'Atta 5 kg', pack: 250, per: 0.25 } as never], have: { atta: 1 }, trim: false, checked: '2026-11-24' };
  s.prep = { '2026-11-23': { 0: 1, 2: 1 } };
  return s;
}

/** A phone: its own state plus an engine talking to the shared server. */
function phone(server: SyncServer, s: State = defaultState(), pageSize?: number) {
  const meta = emptyMeta();
  const engine = new SyncEngine({ server, meta, getState: () => s, pageSize });
  return { s, meta, engine };
}

describe('sync records', () => {
  it('turns the whole save into records and back without losing anything', () => {
    const s = sampleState();
    const recs = toRecords(s);
    const copy = defaultState();
    for (const r of recs.values()) applyRecord(copy, r.kind, r.id, r.data);
    expect(toRecords(copy)).toEqual(recs);
    expect(copy.days).toEqual(s.days);
    expect(copy.weights).toEqual(s.weights);
    expect(copy.profile).toEqual(s.profile);
    expect(copy.myFoods).toEqual(s.myFoods);
    expect(copy.prep).toEqual(s.prep);
  });

  it('carries water on its own day record, both ways, and removes it when the day is emptied', () => {
    const s = defaultState();
    s.days['2026-11-28'] = { e: [], w: 1250 };
    const key = [...toRecords(s).keys()].find((k) => k.includes('2026-11-28'));
    const rec = key ? toRecords(s).get(key) : undefined;
    expect(rec?.data).toMatchObject({ w: 1250 });
    const copy = defaultState();
    applyRecord(copy, 'day', '2026-11-28', rec!.data);
    expect(copy.days['2026-11-28'].w).toBe(1250);
    applyRecord(copy, 'day', '2026-11-28', { steps: null, st: null, w: null, hide: null });
    expect(copy.days['2026-11-28'].w).toBeUndefined();
  });

  it('keeps the workout in progress and recent foods on this phone only', () => {
    const keys = [...toRecords(sampleState()).keys()];
    expect(keys).toContain('session/w1');
    expect(keys).not.toContain('session/w2');
    expect(keys.some((k) => k.startsWith('recent'))).toBe(false);
  });

  it('finds added, changed and deleted records', () => {
    const before = toRecords(sampleState());
    const s = sampleState();
    s.days['2026-11-24'].e[0].g = 150;
    s.days['2026-11-24'].e.splice(1, 1);
    s.weights['2026-11-26'] = 71.1;
    const ops = diffRecords(before, toRecords(s));
    expect(ops.map((o) => `${o.kind}/${o.id}${o.deleted ? ' deleted' : ''}`).sort()).toEqual(['entry/a1', 'entry/a2 deleted', 'weight/2026-11-26']);
  });
});

describe('sync engine', () => {
  it('gets the same log onto a second phone', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    const b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    expect(toRecords(b.s)).toEqual(toRecords(a.s));
    expect(b.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a1', 'a2']);
  });

  it('keeps changes made offline and sends them once the network is back, without duplicates', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    server.failNext = 1;
    await expect(a.engine.sync()).rejects.toThrow('network down');
    expect(a.meta.outbox.length).toBeGreaterThan(0);
    await a.engine.sync();
    await a.engine.sync();
    expect(a.meta.outbox).toEqual([]);
    expect(server.live()).toHaveLength(toRecords(a.s).size);
  });

  it('lets a deletion on one phone win over an edit on another, whichever arrives first', async () => {
    for (const deleteFirst of [true, false]) {
      const server = new FakeServer();
      const a = phone(server, sampleState());
      await a.engine.sync();
      const b = phone(server);
      await b.engine.sync();
      b.s.days['2026-11-24'].e = b.s.days['2026-11-24'].e.filter((e) => e.id !== 'a1');
      a.s.days['2026-11-24'].e[0].g = 250;
      if (deleteFirst) {
        await b.engine.sync();
        await a.engine.sync();
      } else {
        await a.engine.sync();
        await b.engine.sync();
        await a.engine.sync();
      }
      expect(a.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a2']);
      expect(b.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a2']);
    }
  });

  it('sends a change made on this phone instead of overwriting it with the server copy', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    b.s.weights['2026-11-25'] = 80;
    await b.engine.sync();
    a.s.weights['2026-11-25'] = 81;
    await a.engine.sync();
    await b.engine.sync();
    expect(a.s.weights['2026-11-25']).toBe(81);
    expect(b.s.weights['2026-11-25']).toBe(81);
  });

  it('keeps an edit made while a download is running instead of reverting it to the server copy', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    b.s.weights['2026-11-25'] = 80;
    await b.engine.sync();
    const realPull = server.pull.bind(server);
    server.pull = async (after, limit) => {
      const rows = await realPull(after, limit); // includes phone B's 80 kg
      a.s.weights['2026-11-25'] = 70.5; // the user edits on phone A while the download is in flight
      a.engine.capture();
      return rows;
    };
    await a.engine.sync();
    expect(a.s.weights['2026-11-25']).toBe(70.5);
    server.pull = realPull;
    await a.engine.sync();
    await b.engine.sync();
    expect(b.s.weights['2026-11-25']).toBe(70.5);
  });

  it('downloads in pages and remembers where it stopped', async () => {
    const server = new FakeServer();
    await phone(server, sampleState()).engine.sync();
    const b = phone(server, defaultState(), 2);
    await b.engine.sync();
    expect(b.meta.cursor).toBe(server.rev);
    expect(toRecords(b.s).size).toBe(server.live().length);
  });

  it('uploads a large existing log in batches of 500', async () => {
    const server = new FakeServer();
    const s = defaultState();
    s.days['2026-01-01'] = { e: Array.from({ length: 1200 }, (_, i) => entry(`e${i}`, i)) };
    await phone(server, s).engine.sync();
    expect(server.pushCalls).toBe(3);
    expect(server.live()).toHaveLength(1200 + 3); // plus targets, prefs and the shopping list
  });
});
