// The parts of the Sentry SDK the app uses, in their own small chunk that loads after start-up.
// Only error capture: no tracing, replay, feedback or user interaction tracking.
import { BrowserClient, captureException, dedupeIntegration, defaultStackParser, getCurrentScope, globalHandlersIntegration, linkedErrorsIntegration, makeFetchTransport, type ErrorEvent, type Breadcrumb } from '@sentry/browser';

export function initSentry(o: { dsn: string; release: string; environment: string; beforeSend: (e: ErrorEvent) => ErrorEvent | null; beforeBreadcrumb: (b: Breadcrumb) => Breadcrumb | null }) {
  const client = new BrowserClient({
    ...o,
    tracesSampleRate: 0,
    maxBreadcrumbs: 20,
    transport: makeFetchTransport,
    stackParser: defaultStackParser,
    integrations: [globalHandlersIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
  });
  getCurrentScope().setClient(client);
  client.init();
}
export { captureException };
