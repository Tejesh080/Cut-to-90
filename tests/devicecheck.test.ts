// The device check's failure report (scripts/device-check-failed.sh). Its artifact lives in blob storage that some
// readers cannot reach, so the essentials must also be in the job log.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function runReport() {
  const dir = mkdtempSync(join(tmpdir(), 'devcheck-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  // Stand-ins for adb and sudo, so the script runs without an emulator.
  const fake = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  fake('adb', 'case "$*" in *crash*) echo "FATAL EXCEPTION: main";; *) echo "12-09 21:21:01 W chromium: slow frame"; echo "12-09 21:21:02 I unrelated: noise";; esac');
  fake('sudo', 'echo "kernel: emulator was here"');
  const out = join(dir, 'out');
  const r = spawnSync('sh', ['scripts/device-check-failed.sh'], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, OUT: out }, encoding: 'utf8' });
  return { ...r, out };
}

describe('the device check failure report', () => {
  const r = runReport();

  it('still fails the job and keeps the files for the artifact', () => {
    expect(r.status).toBe(1);
    for (const f of ['runner-state.txt', 'crash-buffer.txt', 'logcat-after-failure.txt']) expect(existsSync(join(r.out, f))).toBe(true);
  });

  it('prints the test machine state into the job log', () => {
    expect(r.stdout).toContain('--- memory');
    expect(r.stdout).toContain('kernel: emulator was here');
  });

  it('prints the crash buffer and the app and graphics lines of the device log, without the rest', () => {
    expect(r.stdout).toContain('FATAL EXCEPTION: main');
    expect(r.stdout).toContain('chromium: slow frame');
    expect(r.stdout).not.toContain('unrelated: noise');
  });
});
