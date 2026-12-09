// The repo's front door: the files a visitor reads before the code. They follow the same copy rules as the app,
// and every link in them leads somewhere.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const read = (path: string) => readFileSync(path, 'utf8');
const FORMS = readdirSync('.github/ISSUE_TEMPLATE').map((f) => `.github/ISSUE_TEMPLATE/${f}`);
const FRONT = ['README.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', '.github/pull_request_template.md', ...FORMS];

/** Relative links and image sources in a markdown file, without their #anchors. */
function localLinks(path: string): string[] {
  const text = read(path);
  const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/(?:src|srcset)="([^"]+)"/g)].map((m) => m[1]);
  return targets
    .filter((t) => !/^[a-z]+:/i.test(t) && !t.startsWith('#'))
    .map((t) => normalize(join(dirname(path), t.split('#')[0])));
}

describe('the repo front door', () => {
  it('has a code of conduct that the README and the contributing guide link to', () => {
    expect(existsSync('CODE_OF_CONDUCT.md')).toBe(true);
    expect(read('README.md')).toContain('(CODE_OF_CONDUCT.md)');
    expect(read('CONTRIBUTING.md')).toContain('(CODE_OF_CONDUCT.md)');
  });

  it.each(FRONT)('%s has no em dashes', (path) => {
    expect(read(path)).not.toContain('—');
  });

  it.each(['README.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', 'docs/screenshots/README.md', 'docs/screenshots/india/README.md'])(
    'every relative link in %s points at a file',
    (path) => {
      const missing = localLinks(path).filter((target) => !existsSync(target));
      expect(missing).toEqual([]);
    },
  );
});
