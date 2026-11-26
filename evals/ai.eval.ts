// Runs the AI test set (evals/cases.ts) against the real AI, the way the app uses it: the same request as the
// Edge Function, the same cleaning of the answer, and the app's own sums for what it would show. Needs
// DEEPSEEK_API_KEY (a GitHub Actions secret); without it every case is skipped. Run with `npm run eval`.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val } from '../src/nutrients';
import { aiRow, rowVec } from '../src/ai';
import { extractJson, providerBody, sanitizeReply } from '../supabase/functions/ai-food/sanitize';
import { CASES, type Case } from './cases';
import { gate, score, type Got } from './score';

const KEY = process.env.DEEPSEEK_API_KEY ?? '';
// DEEPSEEK_URL is only for trying the runner against a stand-in server.
const URL_AI = process.env.DEEPSEEK_URL ?? 'https://api.deepseek.com/chat/completions';

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const dataUrl = (file: string) => `data:image/jpeg;base64,${readFileSync(new URL(`./images/${file}`, import.meta.url)).toString('base64')}`;

/** One request as the Edge Function makes it, tried twice. Returns the model's text and the seconds it took. */
async function ask(c: Case): Promise<{ text: string; s: number }> {
  const body = JSON.stringify(providerBody(c.text.trim(), c.image ? dataUrl(c.image) : undefined));
  const t0 = performance.now();
  let last = '';
  for (let tries = 0; tries < 2; tries++) {
    try {
      const res = await fetch(URL_AI, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` }, body, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) {
        last = `provider ${res.status}`;
        continue;
      }
      const out = await res.json();
      const ch = out?.choices?.[0];
      return { text: `${String(ch?.message?.content ?? '')}${ch?.finish_reason && ch.finish_reason !== 'stop' ? ` [finish: ${ch.finish_reason}]` : ''}`, s: (performance.now() - t0) / 1000 };
    } catch (e) {
      last = String(e);
    }
  }
  throw new Error(last);
}

/** What the app would show for an answer: the totals of every item, using the app's own rows and sums. */
function shown(text: string): Got | null {
  const reply = sanitizeReply(extractJson(text));
  if (!reply) return null;
  const rows = reply.items.map((it) => aiRow(it));
  if (process.env.EVAL_DEBUG) console.log(JSON.stringify(rows.map((r) => ({ it: r.it, food: r.food?.name, use: r.use }))));
  const sum = (k: 'kcal' | 'protein' | 'carbs' | 'fat') => rows.reduce((t, r) => t + val(rowVec(r), k), 0);
  return { kcal: sum('kcal'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'), label: rows.length > 0 && rows.every((r) => r.it.from === 'label'), items: rows.length };
}

interface Result { c: Case; pass: boolean; hard: boolean; got: Got | null; why: string[]; s: number }

async function run(c: Case): Promise<Result> {
  try {
    const a = await ask(c);
    const got = shown(a.text);
    if (!got) return { c, pass: false, hard: !!c.hard, got: null, why: [`answer could not be read: ${a.text.replace(/\s+/g, ' ').replace(/\|/g, '/').replace(/^(.{120}).{40,}(.{360})$/, '$1 ... $2')}`], s: a.s };
    const r = score(got, c.want);
    return { c, pass: r.pass, hard: !!c.hard, got, why: r.why, s: a.s };
  } catch (e) {
    return { c, pass: false, hard: !!c.hard, got: null, why: [`no answer: ${String(e).slice(0, 80)}`], s: 0 };
  }
}

/** Runs cases a few at a time, in the order given. */
async function all(cases: Case[], at = 4): Promise<Result[]> {
  const out: Result[] = new Array(cases.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: at }, async () => {
      while (next < cases.length) {
        const i = next++;
        out[i] = await run(cases[i]);
      }
    }),
  );
  return out;
}

function report(results: Result[]) {
  const g = gate(results);
  const row = (r: Result) =>
    `| ${r.pass ? 'pass' : 'FAIL'}${r.hard ? ' (hard)' : ''} | ${r.c.id} | ${r.got ? Math.round(r.got.kcal) : '-'} | ${r.c.want.kcal} | ${r.s.toFixed(1)} s | ${r.why.join('; ') || ''} |`;
  const md = [
    `## AI test set: ${g.passed} of ${g.total} right${g.hardFails ? `, ${g.hardFails} hard case${g.hardFails === 1 ? '' : 's'} failed` : ''}: ${g.ok ? 'OK to merge' : 'NOT OK to merge'}`,
    '',
    '| Result | Case | kcal shown | kcal right | Time | What was off |',
    '| --- | --- | --- | --- | --- | --- |',
    ...results.map(row),
    '',
  ].join('\n');
  writeFileSync(new URL('./report.md', import.meta.url), md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(md);
  return g;
}

describe('the AI test set', () => {
  it.skipIf(!KEY)('answers well enough for the change to go in', async () => {
    const g = report(await all(CASES));
    expect(g.hardFails, 'hard cases (labels) that failed').toBe(0);
    expect(g.passed, `cases right out of ${g.total} (70% needed)`).toBeGreaterThanOrEqual(Math.ceil(g.total * 0.7));
  });
});
