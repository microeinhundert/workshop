import { Cause, Effect, ErrorReporter } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { HttpServerResponse } from 'effect/http';

import { errorBodyResponse } from '#src/app/http/error-responses.ts';
import { isExpectedFailure, isStudioFailure, type ReportedError, reportedErrorType } from '#src/shared/lib/reported-errors.ts';
import { FailureReportIdSchema, newId } from '#src/shared/model/identifiers.ts';

/**
 * The log line of a reported error: an expected failure ({@link isExpectedFailure}) is logged as a warning with its
 * tag and the attributes its class names for the reporters; anything else is a defect, logged as an error with its
 * built-in type only.
 */
const reportLine = (report: ReportedError) => {
  const { attributes, error } = report;

  if (isExpectedFailure(report)) {
    return Effect.logWarning('studio_request_failure').pipe(
      Effect.annotateLogs({
        ...attributes,
        failure: isStudioFailure(error) ? error.name : reportedErrorType(error),
      }),
    );
  }

  return Effect.logError('studio_request_defect').pipe(
    Effect.annotateLogs({
      errorType: reportedErrorType(error),
    }),
  );
};

/**
 * The application's error reporter: logs every reported failure as one line on the reporting fiber, so the line
 * carries that fiber's log annotations (request id, route, method) and goes to its loggers ({@link reportLine}).
 */
export const defectReporter = ErrorReporter.make((report) => {
  Effect.runSyncWith(report.fiber.context)(reportLine(report));
});

/**
 * Reports an unexpected failure to the application's error reporters under a fresh request id, and returns that id.
 * The reporters log the error type with the request's annotations, never raw messages, stacks, payloads, URLs or
 * credentials.
 */
export const reportDefect = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>) {
  const secureRandom = yield* SecureRandom.SecureRandom;
  const requestId = yield* newId(FailureReportIdSchema, secureRandom);
  yield* ErrorReporter.report(cause).pipe(
    Effect.annotateLogs({
      requestId,
    }),
  );

  return requestId;
});

/**
 * Reports an unexpected failure and answers with an opaque 500 that carries only its request id; a request that was
 * only interrupted, for example by a client disconnect, stays interrupted.
 */
export const defectResponse = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>) {
  if (Cause.hasInterruptsOnly(cause)) {
    return yield* Effect.interrupt;
  }

  const requestId = yield* reportDefect(cause);

  const response = errorBodyResponse(
    {
      error: 'Studio request failed',
      requestId,
    },
    500,
  );

  return HttpServerResponse.setHeader(response, 'x-request-id', requestId);
});
