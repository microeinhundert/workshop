import { Context, Effect, Function } from 'effect';
import type { HttpServerResponse } from 'effect/http';

/**
 * Tells the host that a request has ended, which is when its scope has closed and every fiber the request started, such
 * as the handler fiber of an RPC or an MCP call, has finished. Requests served without a host that waits (tests,
 * `effect/http` alone) need not provide it.
 */
export const RequestEnd = Context.Reference<() => void>('@studio/site/app/http/request-end/RequestEnd', {
  defaultValue: () => {
    return Function.constVoid;
  },
});

/**
 * Reports the end of the request to the host once its scope has closed. The scope closes after a client disconnect
 * interrupts the request, and only once the writes that must finish have finished.
 */
export const reportRequestEnd = Effect.fnUntraced(function* <Failure, Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) {
  const ended = yield* RequestEnd;
  yield* Effect.addFinalizer(() => {
    return Effect.sync(ended);
  });

  return yield* handler;
});
