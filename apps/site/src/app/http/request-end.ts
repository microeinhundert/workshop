import { Context, Effect, Function } from 'effect';
import type { HttpServerResponse } from 'effect/http';

/**
 * The effect that tells the host a request has ended, which is when its scope has closed and every fiber the request
 * started, such as the handler fiber of an RPC or an MCP call, has finished. The fiber that closes the scope may be the
 * request's or, for a streamed body, the body's; the effect needs no services, so either may run it. Requests served without a host that waits (tests,
 * `effect/http` alone) need not provide it.
 */
export const RequestEnd = Context.Reference<Effect.Effect<void>>('@studio/site/app/http/request-end/RequestEnd', {
  defaultValue: () => {
    return Effect.void;
  },
});

/**
 * Reports the end of the request to the host once its scope has closed. The scope closes after a client disconnect
 * interrupts the request, and only once the writes that must finish have finished.
 */
export const reportRequestEnd = Effect.fnUntraced(function* <Failure, Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) {
  const ended = yield* RequestEnd;
  yield* ended.pipe(Function.constant, Effect.addFinalizer);

  return yield* handler;
});
