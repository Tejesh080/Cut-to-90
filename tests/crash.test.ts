import { describe, expect, it } from 'vitest';
import type { ErrorEvent } from '@sentry/browser';
import { maskNumbers, pageOnly, reportsAllowed, scrub } from '../src/crash';
import { migrate } from '../src/state';

describe('crash reports carry nothing personal', () => {
  it('keeps only the screen from addresses', () => {
    expect(pageOnly('https://cut-to-90.vercel.app/?q=1#today?x=2')).toBe('#today');
    expect(pageOnly('https://localhost/')).toBe('/');
    expect(pageOnly(undefined)).toBe('');
  });
  it('masks long numbers such as weights or phone numbers in messages', () => {
    expect(maskNumbers('Bad weight 103.4 for 9876543210')).toBe('Bad weight # for #');
    expect(maskNumbers('Index 12 out of range')).toBe('Index 12 out of range');
  });
  it('drops user, extra data, non-navigation breadcrumbs and full URLs', () => {
    const e = {
      type: undefined,
      user: { id: 'x', email: 'a@b.c' },
      extra: { log: 'paneer 200 g' },
      server_name: 'phone',
      request: { url: 'https://cut-to-90.vercel.app/#shop?item=5', headers: { Cookie: 'x' } },
      message: 'weight 88.5',
      exception: { values: [{ type: 'TypeError', value: 'Cannot read 12345 of undefined' }] },
      breadcrumbs: [
        { category: 'ui.input', message: 'typed 2 rotis' },
        { category: 'console', message: 'debug' },
        { category: 'navigation', data: { from: 'https://x/#today?a=1', to: 'https://x/#shop' } },
      ],
    } as unknown as ErrorEvent;
    const out = scrub(e)!;
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.server_name).toBeUndefined();
    expect(out.request).toEqual({ url: '#shop' });
    expect(out.message).toBe('weight #');
    expect(out.exception!.values![0].value).toBe('Cannot read # of undefined');
    expect(out.breadcrumbs).toEqual([{ category: 'navigation', data: { from: '#today', to: '#shop' } }]);
  });
  it('treats saves from before the switch existed as on, and keeps an off choice', () => {
    const old = migrate({ prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR' }, days: {}, weights: {}, targets: {} });
    expect(old.prefs.crash !== false).toBe(true);
    const off = migrate({ prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR', crash: false }, days: {}, weights: {}, targets: {} });
    expect(off.prefs.crash).toBe(false);
  });
});

describe('where crash reports run', () => {
  it('runs in the Android app, whose internal address is https://localhost', () => {
    expect(reportsAllowed('localhost', 'android')).toBe(true);
  });
  it('runs on the live website', () => {
    expect(reportsAllowed('cut-to-90.vercel.app', 'web')).toBe(true);
  });
  it('stays off for a local dev server and inside Claude previews', () => {
    expect(reportsAllowed('localhost', 'web')).toBe(false);
    expect(reportsAllowed('127.0.0.1', 'web')).toBe(false);
    expect(reportsAllowed('abc.claudeusercontent.com', 'web')).toBe(false);
  });
});
