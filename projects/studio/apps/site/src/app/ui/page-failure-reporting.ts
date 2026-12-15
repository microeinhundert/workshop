import { Cause, Effect, ErrorReporter } from 'effect';

/**
 * The reporter of the hydrated Studio page: logs every error `ErrorReporter` hands it (one per failure or defect of a
 * reported cause not reported before; none for an ignored error or an interruption) as one `studio_page_failure`
 * error line on the reporting fiber, with the error as `Cause.pretty` renders it (its stack, and the chain of its
 * `cause`s below) and its severity as annotations, so the line goes to that fiber's loggers (the browser console by
 * default).
 */
const pageFailureReporter = ErrorReporter.make(({ error, fiber, severity }) => {
  const line = Effect.logError('studio_page_failure').pipe(
    Effect.annotateLogs({
      error: Cause.pretty(Cause.die(error)),
      severity,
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
