import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The privacy policy has two copies that must say the same: docs/PRIVACY.md in the repo and public/privacy.html,
// the page Google Play links to.
const md = readFileSync('docs/PRIVACY.md', 'utf8');
const html = readFileSync('public/privacy.html', 'utf8');
const updated = (text: string) => /Last updated: (\d{1,2} [A-Z][a-z]+ \d{4})/.exec(text)?.[1];

describe('privacy policy', () => {
  it('has the same date in both copies', () => {
    expect(updated(md)).toBeTruthy();
    expect(updated(html)).toBe(updated(md));
  });
  it('names the website page the Android app plays technique videos through', () => {
    const relay = /RELAY_ORIGIN[^\n]*?'https:\/\/([^']+)'/.exec(readFileSync('src/video.ts', 'utf8'))?.[1];
    expect(relay).toBeTruthy();
    expect(md).toContain(relay!);
    expect(html).toContain(relay!);
  });
});
