// The app is called Cals and Reps. Everywhere a person can see the name, it is that name; the old project name
// (Cut to 90) is left only where changing it would lose data or break a live address.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { APP_NAME, TAGLINE } from '../src/brand';

const read = (p: string) => readFileSync(p, 'utf8');
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

describe('the app name', () => {
  it('is Cals and Reps, with its tagline', () => {
    expect(APP_NAME).toBe('Cals and Reps');
    expect(TAGLINE).toBe('Daily AI calories and workouts tracker');
  });

  it('is the name Android shows under the icon and in the widget', () => {
    const xml = read('android/app/src/main/res/values/strings.xml');
    expect(xml).toContain(`<string name="app_name">${APP_NAME}</string>`);
    expect(xml).toContain(`<string name="title_activity_main">${APP_NAME}</string>`);
    expect(xml).toContain(`Open ${APP_NAME} to start`);
    expect(read('capacitor.config.ts')).toContain(`appName: '${APP_NAME}'`);
  });

  it('is in the page title, the install manifest and the privacy policy', () => {
    expect(read('index.html')).toContain(`<title>${APP_NAME}</title>`);
    const m = JSON.parse(read('public/manifest.webmanifest')) as { name: string; short_name: string };
    expect(m.short_name).toBe(APP_NAME);
    expect(m.name).toBe(`${APP_NAME}: ${TAGLINE}`);
    expect(read('public/privacy.html')).toContain(`<h1>${APP_NAME} privacy policy</h1>`);
    expect(read('docs/PRIVACY.md')).toContain(`# ${APP_NAME} privacy policy`);
  });

  it('keeps the ids that hold people\'s data', () => {
    expect(read('capacitor.config.ts')).toContain("appId: 'com.cutto90.app'");
    expect(read('src/state.ts')).toContain("const DB_NAME = 'cutto90'");
    expect(read('src/state.ts')).toContain("const LS_KEY = 'cutto90.state'");
  });

  it('leaves no "Cut to 90" anywhere a person reads', () => {
    const files = [
      ...walk('src'),
      ...walk('android/app/src/main/res'),
      ...walk('.github'),
      'index.html', 'public/manifest.webmanifest', 'public/privacy.html',
      'README.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', 'AGENTS.md',
      ...readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
      'docs/screenshots/README.md', 'docs/screenshots/india/README.md',
      'scripts/readme-art.mjs', 'supabase/functions/ai-food/index.ts',
    ].filter((f) => !/\.(png|jpg|webp|ico)$/.test(f));
    const left = files.filter((f) => /cut to 90/i.test(read(f)));
    expect(left).toEqual([]);
  });
});
