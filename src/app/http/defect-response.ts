import { Array, Cause, Console, Effect, HashSet } from 'effect';

import { jsonResponse } from '@/app/http/responses';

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
  const match = SOURCE_FRAME_PATTERN.exec(stackLine);

  if (match === null) {
    return [];
  }

  const [, file, line, column] = match;

  return [{ column: Number(column), file, line: Number(line) }];
};

/**
 * Collects the Studio frames of an error's stack, skipping the message line that could contain user data.
 */
const sourceFrames = (value: unknown) => {
  if (!(value instanceof Error)) {
    return [];
  }

  const stackLines = (value.stack ?? '').split('\n').slice(1);

  return Array.flatMap(stackLines, sourceFrame).slice(0, MAX_SOURCE_FRAMES);
};

/**
 * Names the error class when it is a built-in one, and `Unknown` otherwise.
 */
const errorType = (value: unknown) => {
  if (value instanceof Error && HashSet.has(REPORTED_ERROR_NAMES, value.name)) {
    return value.name;
  }

  return 'Unknown';
};

/**
 * The thrown defect or failed error of a cause reason; interruptions carry no value.
 */
const reasonValue = (reason: Cause.Reason<unknown>) => {
  if (Cause.isDieReason(reason)) {
    return reason.defect;
  }

  if (Cause.isFailReason(reason)) {
    return reason.error;
  }

  return null;
};

/**
 * Summarizes one cause reason as its kind, error type and Studio stack frames.
 */
const describeReason = (reason: Cause.Reason<unknown>) => {
  const value = reasonValue(reason);

  return { frames: sourceFrames(value), kind: reason._tag, type: errorType(value) };
};

/**
 * Whether the request was only interrupted, for example by a client disconnect, rather than failing.
 */
const isInterruptOnly = (cause: Cause.Cause<unknown>) => {
  return Array.isReadonlyArrayNonEmpty(cause.reasons) && cause.reasons.every(Cause.isInterruptReason);
};

/**
 * Logs a structured defect report and returns its request id.
 * Never serialize raw errors, messages, stacks, payloads, URLs, or credentials.
 */
export const reportDefect = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>, request: Pick<Request, 'method'>, route: string) {
  const requestId = yield* Effect.sync(() => {
    return crypto.randomUUID();
  });

  const reasons = cause.reasons.map(describeReason);
  yield* Console.error(JSON.stringify({ event: 'studio_request_defect', method: request.method, reasons, request_id: requestId, route }));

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
  const response = jsonResponse({ error: 'Studio request failed', request_id: requestId }, 500);
  response.headers.set('x-request-id', requestId);

  return response;
});
