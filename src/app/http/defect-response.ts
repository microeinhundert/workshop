import { Array, Cause, Console, Effect, HashSet, Number, Option, Predicate, String } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { JSON_RESPONSE_OPTIONS } from '@/app/http/responses';
import { encodeJson } from '@/shared/lib/json-text';
import { randomUuid } from '@/shared/lib/random-id';

/**
 * Upper bound on stack frames reported per failure, which keeps log lines short.
 */
const MAX_SOURCE_FRAMES = 8;

/**
 * Built-in error names that are safe to log; any other name could carry user data and is reported as `Unknown`.
 */
const REPORTED_ERROR_NAMES = HashSet.make('Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError');

/**
 * Matches stack frames from the Studio's own bundles and modules, capturing file, line and column only.
 */
const SOURCE_FRAME_PATTERN = /[/ (]((?:index|core|frontend|http|generation-service|draft-service|bfl-generator)\.(?:js|tsx?)):(\d+):(\d+)\)?$/u;

/**
 * Extracts the file position of one stack line, or nothing when the frame is not Studio code.
 */
const sourceFrame = (stackLine: string) => {
  return Option.flatMap(Option.fromNullishOr(SOURCE_FRAME_PATTERN.exec(stackLine)), ([, file, line, column]) => {
    return Option.all({ column: Number.parse(column), file: Option.fromNullishOr(file), line: Number.parse(line) });
  });
};

/**
 * Collects the Studio frames of an error's stack, skipping the message line that could contain user data.
 */
const sourceFrames = (error: Option.Option<Error>) => {
  const stack = Option.getOrElse(
    Option.flatMap(error, (value) => {
      return Option.fromNullishOr(value.stack);
    }),
    () => {
      return '';
    },
  );

  const frames = Array.getSomes(Array.map(Array.drop(String.split(stack, '\n'), 1), sourceFrame));

  return Array.take(frames, MAX_SOURCE_FRAMES);
};

/**
 * Names the error class when it is a built-in one, and `Unknown` otherwise.
 */
const errorType = (error: Option.Option<Error>) => {
  const name = Option.map(error, (value) => {
    return value.name;
  });

  return Option.getOrElse(
    Option.filter(name, (value) => {
      return HashSet.has(REPORTED_ERROR_NAMES, value);
    }),
    () => {
      return 'Unknown';
    },
  );
};

/**
 * The thrown defect or failed error of a cause reason, when it is an `Error`; interruptions carry no value.
 */
const reasonError = (reason: Cause.Reason<unknown>) => {
  if (Cause.isDieReason(reason)) {
    return Option.liftPredicate(reason.defect, Predicate.isError);
  }

  if (Cause.isFailReason(reason)) {
    return Option.liftPredicate(reason.error, Predicate.isError);
  }

  return Option.none<Error>();
};

/**
 * Summarizes one cause reason as its kind, error type and Studio stack frames.
 */
const describeReason = (reason: Cause.Reason<unknown>) => {
  const error = reasonError(reason);

  return { frames: sourceFrames(error), kind: reason._tag, type: errorType(error) };
};

/**
 * Whether the request was only interrupted, for example by a client disconnect, rather than failing.
 */
const isInterruptOnly = (cause: Cause.Cause<unknown>) => {
  return Array.isReadonlyArrayNonEmpty(cause.reasons) && Array.every(cause.reasons, Cause.isInterruptReason);
};

/**
 * Logs a structured defect report and returns its request id.
 * Never serialize raw errors, messages, stacks, payloads, URLs, or credentials.
 */
export const reportDefect = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>, request: Pick<Request, 'method'>, route: string) {
  const requestId = yield* randomUuid;
  const reasons = Array.map(cause.reasons, describeReason);
  const report = yield* encodeJson({ event: 'studio_request_defect', method: request.method, reasons, request_id: requestId, route });
  yield* Console.error(report);

  return requestId;
});

/**
 * Logs an unexpected failure and answers with an opaque 500 that carries only its request id.
 */
export const defectResponse = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>, request: Pick<Request, 'method'>, route: string) {
  if (isInterruptOnly(cause)) {
    return yield* Effect.interrupt;
  }

  const requestId = yield* reportDefect(cause, request, route);

  const response = HttpServerResponse.setStatus(HttpServerResponse.jsonUnsafe({ error: 'Studio request failed', request_id: requestId }, JSON_RESPONSE_OPTIONS), 500);

  return HttpServerResponse.setHeader(response, 'x-request-id', requestId);
});
