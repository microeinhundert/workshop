import { Effect } from 'effect';

/**
 * The log annotation that marks the package's own logs, which its logger never sends back to Sentry.
 */
export const SENTRY_INTERNAL_ANNOTATION = 'sentry.internal';

/**
 * Marks the logs of an effect as the package's own, so its logger never sends them back to Sentry.
 */
export const markInternal = Effect.annotateLogs(SENTRY_INTERNAL_ANNOTATION, true);
