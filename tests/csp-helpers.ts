// Every outside service the app calls, taken from the code that calls it, for tests/csp.test.ts.
import { readFileSync } from 'node:fs';

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const first = (text: string, re: RegExp) => re.exec(text)?.[0] ?? '';

export const CONFIG_URL: string[] = [
  first(src('config.ts'), /https:\/\/[a-z0-9]+\.supabase\.co/), // sync, AI logging
  first(src('foods.ts'), /https:\/\/world\.openfoodfacts\.org/), // barcode lookups
  'https://' + first(src('crash.ts'), /o\d+\.ingest\.us\.sentry\.io/), // crash reports
];
