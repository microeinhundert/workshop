import { Cause, Effect, ErrorReporter } from 'effect';

/**
 * The reporter of the hydrated Studio page: logs every reported cause as one `studio_page_failure` error line on the
 * reporting fiber, with the cause as its `cause` annotation, so the line goes to that fiber's loggers (the browser
 * console by default).
 */
const pageFailureReporter = ErrorReporter.make(({ cause, fiber }) => {
  const line = Effect.logError('studio_page_failure').pipe(
    Effect.annotateLogs({
      cause: Cause.pretty(cause),
    }),
  );

  Effect.runSyncWith(fiber.context)(line);
});

/**
 * Installs {@link pageFailureReporter} in the page's runtime, so what its code hands `ErrorReporter.report` (as
 * `settleErasure` does with a defect) reaches the console.
 */
export const pageFailureReportingLayer = ErrorReporter.layer([pageFailureReporter], {
  mergeWithExisting: true,
});
