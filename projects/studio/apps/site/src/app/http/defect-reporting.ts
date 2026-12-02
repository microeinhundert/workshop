import { Cause, Effect, ErrorReporter, HashSet, Record } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { HttpServerResponse } from 'effect/http';

import { errorBodyResponse } from '#src/app/http/error-responses.ts';
import { FailureReportIdSchema, newId } from '#src/shared/model/identifiers.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * Built-in error names that are safe to log; any other name could carry user data and is reported as `Unknown`.
 */
const REPORTED_ERROR_NAMES = HashSet.make('Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError');

/**
 * Names a reported error by its class when it is a built-in one, and `Unknown` otherwise; its message is never
 * logged because it may carry URLs, payloads or credentials.
 */
const reportedErrorType = (error: Error) => {
  if (!HashSet.has(REPORTED_ERROR_NAMES, error.name)) {
    return 'Unknown';
  }

  return error.name;
};

/**
 * What an error reporter is told of one reported error, as `ErrorReporter.make` hands it.
 */
type ReportedError = Parameters<Parameters<typeof ErrorReporter.make>[0]>[0];

/**
 * The tags of the failures Studio classifies, which a caller can meet: a reported error that carries one as its name
 * is such a failure rather than a defect. The reporters are handed an `Error` rebuilt from the failure, which keeps its
 * tag as its name.
 */
const STUDIO_FAILURE_TAGS = HashSet.fromIterable(Record.keys(StudioFailureSchema.cases));

/**
 * Whether a reported error is a failure Studio classifies.
 */
const isStudioFailure = (error: Error) => {
  return HashSet.has(STUDIO_FAILURE_TAGS, error.name);
};

/**
 * The log line of a reported error: a classified Studio failure, or any error its class marks `Warn`, is an expected
 * failure, logged as a warning with its tag and the attributes its class names for the reporters; anything else is a
 * defect, logged as an error with its built-in type only.
 */
const reportLine = ({ attributes, error, severity }: ReportedError) => {
  if (isStudioFailure(error) || severity === 'Warn') {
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
