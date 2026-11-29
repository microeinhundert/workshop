import { Clock, Effect } from 'effect';
import { HttpServerRequest, type HttpServerResponse } from 'effect/http';

/**
 * Logs every request that finishes, including early rejections and 404s, as one `studio_request` entry annotated with
 * its method, response status and duration in milliseconds: no URL, path id or query ever reaches the logs.
 */
export const logRequest = Effect.fnUntraced(function* <Failure, Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
  const start = yield* Clock.currentTimeMillis;
  const response = yield* handler;
  const end = yield* Clock.currentTimeMillis;

  yield* Effect.logInfo('studio_request').pipe(
    Effect.annotateLogs({
      durationMs: end - start,
      method: httpServerRequest.method,
      status: response.status,
    }),
  );

  return response;
});
