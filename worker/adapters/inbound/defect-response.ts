import { Cause, Effect } from 'effect';
import { jsonResponse } from './responses.ts';
const errorNames = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'SyntaxError',
  'ReferenceError',
  'URIError',
  'EvalError',
]);
function sourceFrames(value: unknown) {
  if (!(value instanceof Error)) return [];
  return (value.stack || '')
    .split('\n')
    .slice(1)
    .flatMap((line) => {
      const match = line.match(
        /[/ (]((?:index|core|frontend|http|generation-service|draft-service|bfl-generator)\.(?:js|tsx?)):(\d+):(\d+)\)?$/,
      );
      return match
        ? [{ file: match[1], line: Number(match[2]), column: Number(match[3]) }]
        : [];
    })
    .slice(0, 8);
}
/** Never serialize raw errors, messages, stacks, payloads, URLs, or credentials. */
export function reportDefect(
  cause: Cause.Cause<unknown>,
  request: Pick<Request, 'method'>,
  route: string,
) {
  return Effect.gen(function* () {
    const requestId = yield* Effect.sync(() => crypto.randomUUID());
    const reasons = cause.reasons.map((reason) => {
      const value = Cause.isDieReason(reason)
        ? reason.defect
        : Cause.isFailReason(reason)
          ? reason.error
          : undefined;
      return {
        kind: reason._tag,
        frames: sourceFrames(value),
        type:
          value instanceof Error && errorNames.has(value.name) ? value.name : 'Unknown',
      };
    });
    yield* Effect.sync(() =>
      console.error(
        JSON.stringify({
          event: 'studio_request_defect',
          request_id: requestId,
          route,
          method: request.method,
          reasons,
        }),
      ),
    );
    return requestId;
  });
}
export function defectResponse(
  cause: Cause.Cause<unknown>,
  request: Pick<Request, 'method'>,
  route: string,
) {
  return Effect.gen(function* () {
    if (cause.reasons.length && cause.reasons.every(Cause.isInterruptReason))
      return yield* Effect.interrupt;
    const requestId = yield* reportDefect(cause, request, route);
    const response = jsonResponse(
      { error: 'Studio request failed', request_id: requestId },
      500,
    );
    response.headers.set('x-request-id', requestId);
    return response;
  });
}
