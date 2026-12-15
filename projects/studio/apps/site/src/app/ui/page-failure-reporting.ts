import { Effect, ErrorReporter } from 'effect';

/**
 * The reporter of the hydrated Studio page: logs every reported cause as one error line on the reporting fiber, so the
 * line goes to that fiber's loggers (the browser console by default).
 */
const pageFailureReporter = ErrorReporter.make((report) => {
  Effect.runSyncWith(report.fiber.context)(Effect.logError('studio_page_failure', report.cause));
});

/**
 * Installs {@link pageFailureReporter} in the page's runtime, so what its code hands `ErrorReporter.report` (as
 * `settleErasure` does with a defect) reaches the console.
 */
export const pageFailureReportingLayer = ErrorReporter.layer([pageFailureReporter], {
  mergeWithExisting: true,
});
