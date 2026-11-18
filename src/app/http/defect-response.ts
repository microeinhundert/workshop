import { Cause, Effect } from 'effect';

import { jsonResponse } from '@/app/http/responses';

const errorNames = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError']);

function sourceFrames(value: unknown) {
  if (!(value instanceof Error)) {
    return [];
  }
  return (value.stack || '')
    .split('\n')
    .slice(1)
    .flatMap((line) => {
      const match = /[/ (]((?:index|core|frontend|http|generation-service|draft-service|bfl-generator)\.(?:js|tsx?)):(\d+):(\d+)\)?$/.exec(line);
      return match ? [{ column: Number(match[3]), file: match[1], line: Number(match[2]) }] : [];
    })
    .slice(0, 8);
}

/** Never serialize raw errors, messages, stacks, payloads, URLs, or credentials. */
export function reportDefect(cause: Cause.Cause<unknown>, request: Pick<Request, 'method'>, route: string) {
  return Effect.gen(function* () {
    const requestId = yield* Effect.sync(() => {
      return crypto.randomUUID();
    });
    const reasons = cause.reasons.map((reason) => {
      const value = Cause.isDieReason(reason) ? reason.defect : Cause.isFailReason(reason) ? reason.error : undefined;
      return {
        frames: sourceFrames(value),
        kind: reason._tag,
        type: value instanceof Error && errorNames.has(value.name) ? value.name : 'Unknown',
      };
    });
    yield* Effect.sync(() => {
      console.error(
        JSON.stringify({
          event: 'studio_request_defect',
          request_id: requestId,
          route,
          method: request.method,
          reasons,
        }),
      );
    });
    return requestId;
  });
}

export function defectResponse(cause: Cause.Cause<unknown>, request: Pick<Request, 'method'>, route: string) {
  return Effect.gen(function* () {
    if (cause.reasons.length > 0 && cause.reasons.every(Cause.isInterruptReason)) {
      return yield* Effect.interrupt;
    }
    const requestId = yield* reportDefect(cause, request, route);
    const response = jsonResponse({ error: 'Studio request failed', request_id: requestId }, 500);
    response.headers.set('x-request-id', requestId);
    return response;
  });
}
