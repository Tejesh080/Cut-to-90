import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Every main build is published as a pre-release with its debug APK, so the owner's phone updates itself through
// Obtainium (docs/ANDROID.md). The tag and the app's version name must match, or Obtainium cannot tell an update.
const wf = readFileSync('.github/workflows/android.yml', 'utf8');
const gradle = readFileSync('android/app/build.gradle', 'utf8');
const step = wf.slice(wf.indexOf('- name: Publish the test build'), wf.indexOf('release-aab:'));

describe('test builds that update themselves', () => {
  it('names each test build after its build number, debug only', () => {
    expect(gradle).toMatch(/def testBuild = project\.findProperty\('testBuild'\)/);
    expect(gradle).toMatch(/debug \{[^}]*versionNameSuffix "-test\.\$\{testBuild\}"/);
    expect(wf).toMatch(/assembleDebug --no-daemon -PtestBuild=\$\{\{ github\.run_number \}\}/);
  });
  it('publishes only from main, as the latest full release, tagged with the same version name', () => {
    expect(step).toContain("if: github.event_name == 'push' && github.ref == 'refs/heads/main'");
    expect(step).toMatch(/tag="v\$\{base\}-test\.\$\{\{ github\.run_number \}\}"/);
    expect(step).toContain('--latest');
    expect(step).not.toContain('--prerelease'); // Obtainium skips pre-releases unless a switch is on
    expect(wf).toMatch(/permissions:\s*\n\s*contents: write/);
  });
  it('keeps only the last few test builds', () => {
    expect(step).toMatch(/gh release delete/);
    expect(step).toContain('--cleanup-tag');
  });
  it('never touches the Play release signing', () => {
    expect(step).not.toMatch(/KEYSTORE|bundleRelease/);
  });
});
