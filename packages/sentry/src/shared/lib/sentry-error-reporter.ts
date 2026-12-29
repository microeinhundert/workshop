import { Effect, ErrorReporter, Option } from 'effect';

import { reportedSeverity } from '#src/shared/lib/asked-severity.ts';
import { draftOfExceptions } from '#src/shared/lib/sentry-capture.ts';
import { SentryClient } from '#src/shared/lib/sentry-client.ts';
import type { SentryMechanism } from '#src/shared/lib/sentry-event.ts';
import { exceptionChainOf } from '#src/shared/lib/sentry-exception.ts';

/**
 * The mechanism of an error Effect reported on its own, which nothing in the program handled.
 */
const REPORTED_MECHANISM: SentryMechanism = {
  handled: false,
  type: 'effect',
};

/**
 * An error reporter that captures every error Effect reports (an `Effect.withErrorReporting`
 * failure, a fiber's unhandled cause) as an error event of its own, at the level of the severity its
 * class asks for and else as an error. Effect reports each failure and defect of a cause on its own,
 * so each event describes only the error it was reported for; the whole cause stays in the hint.
 */
const makeSentryErrorReporter = Effect.map(Effect.service(SentryClient), (holder) => {
  return ErrorReporter.make((report) => {
    const client = holder.current();

    if (Option.isNone(client)) {
      return;
    }

    const hint = {
      cause: Option.some(report.cause),
      error: Option.some(report.error),
      severity: reportedSeverity(report.cause, report.severity),
    };

    client.value.captureEvent(report.fiber, draftOfExceptions(exceptionChainOf(report.error, REPORTED_MECHANISM), hint), hint);
  });
});

/**
 * The client's error reporter beside the reporters already in place.
 */
export const layerErrorReporter = ErrorReporter.layer([makeSentryErrorReporter], {
  mergeWithExisting: true,
});
