import { Array, Cause, Console, Effect, HashSet } from 'effect';

import { jsonResponse } from '@/app/http/responses';

const MAX_SOURCE_FRAMES = 8;

const REPORTED_ERROR_NAMES = HashSet.make('Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError');

const SOURCE_FRAME_PATTERN = /[/ (]((?:index|core|frontend|http|generation-service|draft-service|bfl-generator)\.(?:js|tsx?)):(\d+):(\d+)\)?$/u;

const sourceFrame = (stackLine: string) => {
  const match = SOURCE_FRAME_PATTERN.exec(stackLine);
  if (match === null) {
    return [];
  }
  const [, file, line, column] = match;
  return [{ column: Number(column), file, line: Number(line) }];
};

const sourceFrames = (value: unknown) => {
  if (!(value instanceof Error)) {
    return [];
  }
  const stackLines = (value.stack ?? '').split('\n').slice(1);
  return Array.flatMap(stackLines, sourceFrame).slice(0, MAX_SOURCE_FRAMES);
};

const errorType = (value: unknown) => {
  if (value instanceof Error && HashSet.has(REPORTED_ERROR_NAMES, value.name)) {
    return value.name;
  }
  return 'Unknown';
};

const reasonValue = (reason: Cause.Reason<unknown>) => {
  if (Cause.isDieReason(reason)) {
    return reason.defect;
  }
  if (Cause.isFailReason(reason)) {
    return reason.error;
  }
  return null;
};

const describeReason = (reason: Cause.Reason<unknown>) => {
  const value = reasonValue(reason);
  return { frames: sourceFrames(value), kind: reason._tag, type: errorType(value) };
};

const isInterruptOnly = (cause: Cause.Cause<unknown>) => {
  return Array.isReadonlyArrayNonEmpty(cause.reasons) && cause.reasons.every(Cause.isInterruptReason);
};

/** Never serialize raw errors, messages, stacks, payloads, URLs, or credentials. */
export const reportDefect = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>, request: Pick<Request, 'method'>, route: string) {
  const requestId = yield* Effect.sync(() => {
    return crypto.randomUUID();
  });
  const reasons = cause.reasons.map(describeReason);
  yield* Console.error(JSON.stringify({ event: 'studio_request_defect', method: request.method, reasons, request_id: requestId, route }));
  return requestId;
});

/** Logs an unexpected failure and answers with an opaque 500 that carries only its request id. */
export const defectResponse = Effect.fnUntraced(function* (cause: Cause.Cause<unknown>, request: Pick<Request, 'method'>, route: string) {
  if (isInterruptOnly(cause)) {
    return yield* Effect.interrupt;
  }
  const requestId = yield* reportDefect(cause, request, route);
  const response = jsonResponse({ error: 'Studio request failed', request_id: requestId }, 500);
  response.headers.set('x-request-id', requestId);
  return response;
});
