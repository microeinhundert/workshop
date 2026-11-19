import { Cause, Effect, ErrorReporter, HashSet } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { UNCACHED_RESPONSE_OPTIONS } from '@/app/http/error-responses';
import { randomUuid } from '@/shared/lib/random-id';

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
 * The application's error reporter: logs every reported failure as one error line on the reporting fiber, so the
 * line carries that fiber's log annotations (request id, route, method) and goes to its loggers.
 */
export const defectReporter = ErrorReporter.make(({ error, fiber }) => {
  Effect.runSyncWith(fiber.context)(Effect.logError('studio_request_defect').pipe(Effect.annotateLogs({ error_type: reportedErrorType(error) })));
});

/**
 * Reports an unexpected failure to the application's error reporters under a fresh request id, and returns that id.
 * The reporters log the error type with the request's annotations, never raw messages, stacks, payloads, URLs or
 * credentials.
 */
export const reportDefect = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>) {
  const requestId = yield* randomUuid;
  yield* ErrorReporter.report(cause).pipe(Effect.annotateLogs({ request_id: requestId }));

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

  const response = HttpServerResponse.setStatus(HttpServerResponse.jsonUnsafe({ error: 'Studio request failed', request_id: requestId }, UNCACHED_RESPONSE_OPTIONS), 500);

  return HttpServerResponse.setHeader(response, 'x-request-id', requestId);
});
