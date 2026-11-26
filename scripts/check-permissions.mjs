// Fails the build if the Android app ends up asking for any health permission other than reading steps.
// The health plugin declares every permission it can use; AndroidManifest.xml removes all but one. A plugin update
// that adds a new permission would otherwise slip into the app unnoticed, and Google Play reviews every one.
// Run after a Gradle build: node scripts/check-permissions.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ALLOWED = new Set(['android.permission.health.READ_STEPS']);
const ROOT = 'android/app/build/intermediates';

function find(dir, out = []) {
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of names) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) find(p, out);
    else if (n === 'AndroidManifest.xml' && /merged_manifest/.test(p)) out.push(p);
  }
  return out;
}

const files = find(ROOT);
if (!files.length) {
  console.error(`No merged AndroidManifest.xml under ${ROOT}. Build the app first; this check must not pass without looking.`);
  process.exit(1);
}
let bad = false;
for (const f of files) {
  const found = new Set(readFileSync(f, 'utf8').match(/android\.permission\.health\.[A-Z0-9_]+/g) ?? []);
  const extra = [...found].filter((p) => !ALLOWED.has(p));
  const missing = [...ALLOWED].filter((p) => !found.has(p));
  if (extra.length || missing.length) {
    bad = true;
    console.error(`${f}\n  not allowed: ${extra.join(', ') || 'none'}\n  missing: ${missing.join(', ') || 'none'}`);
  } else console.log(`${f}: health permissions are exactly ${[...found].join(', ')}`);
}
process.exit(bad ? 1 : 0);
