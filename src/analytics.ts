import { inject, pageview } from '@vercel/analytics';
import { isNative } from './native';

/**
 * Anonymous page-view counts with Vercel Web Analytics: no cookies, no personal identifiers.
 * Only the tab name is sent (for example "/today"), never anything from the user's log.
 * Inactive in development, on localhost, inside Claude previews and inside the Android app.
 */
const enabled = import.meta.env.PROD && !isNative() && !/^(localhost|127\.0\.0\.1)$|claude|anthropic/i.test(location.hostname);
if (enabled) inject({ mode: 'production', disableAutoTrack: true });

let last = '';
export function trackView(tab: string) {
  if (!enabled || tab === last) return;
  last = tab;
  pageview({ route: '/' + tab, path: '/' + tab });
}
