import { Context, Effect, Function } from 'effect';
import type { HttpServerResponse } from 'effect/http';

/**
 * The effect that tells the host a request has ended, which is when its scope has closed and every fiber the request
 * started, such as the handler fiber of an RPC or an MCP call, has finished. For an Effect `Stream` body that is sent, such as the
 * Site's snapshot downloads (not for HEAD, 204, 205 or 304) the scope stays open until the body stream exits
 * (`toWebHandlerWith` transfers it), so the body's fiber may close it; a body that is not a stream, or a stream body that
 * is omitted, closes it at hand-off on the request fiber. The effect needs no services, so either
 * fiber may run it. Requests served without a host that waits (tests, `effect/http` alone) need not provide it.
 */
export const RequestEnd = Context.Reference<Effect.Effect<void>>('@microeinhundert/studio-site/app/http/request-end/RequestEnd', {
  defaultValue: () => {
    return Effect.void;
  },
});

/**
 * Reports the end of the request to the host once its scope has closed. The scope closes after a client disconnect
 * interrupts the request, and only once the writes that must finish have finished.
 */
export const reportRequestEnd = Effect.fnUntraced(function* <Failure, Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) {
  const requestEnd = yield* RequestEnd;
  yield* requestEnd.pipe(Function.constant, Effect.addFinalizer);

  return yield* handler;
});
