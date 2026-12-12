import { Effect, ErrorReporter, Option } from 'effect';

import { draftOfCause } from '#src/shared/lib/sentry-capture.ts';
import { SentryClient } from '#src/shared/lib/sentry-client.ts';
import type { SentryMechanism } from '#src/shared/lib/sentry-event.ts';

/**
 * The mechanism of an error Effect reported on its own, which nothing in the program handled.
 */
const REPORTED_MECHANISM: SentryMechanism = {
  handled: false,
  type: 'effect',
};

/**
 * An error reporter that captures every error Effect reports (an `Effect.withErrorReporting` failure, a fiber's
 * unhandled cause) as an error event at the level of the severity its class asks for.
 */
export const makeSentryErrorReporter = Effect.map(Effect.service(SentryClient), (client) => {
  return ErrorReporter.make((report) => {
    const hint = {
      cause: Option.some(report.cause),
      error: Option.some(report.error),
      severity: Option.some(report.severity),
    };

    const draft = draftOfCause(report.cause, REPORTED_MECHANISM, hint);

    if (Option.isNone(draft)) {
      return;
    }

    client.captureEvent(report.fiber, draft.value, hint);
  });
});

/**
 * The client's error reporter beside the reporters already in place.
 */
export const layerErrorReporter = ErrorReporter.layer([makeSentryErrorReporter], {
  mergeWithExisting: true,
});
