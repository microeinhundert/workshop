import { Effect, Option, Queue } from 'effect';
import { Headers, type HttpServerError, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { LOOPBACK, serveOnLoopback } from '#src/app/vite/loopback-server.ts';

/**
 * One request the upstream received: its method, path and query, content type and body.
 */
export interface UpstreamRequest {
  readonly body: string;
  readonly contentType: string | undefined;
  readonly method: string;
  readonly url: string;
}

/**
 * The status the upstream answers every request with, distinct from a relay's own answers.
 */
export const UPSTREAM_STATUS = 202;

/**
 * The rate limits the upstream answers every request with, as Sentry's ingestion tells a client to back off.
 */
export const UPSTREAM_RATE_LIMITS = '60:error:organization';

/**
 * Records a request into the queue and answers it with {@link UPSTREAM_STATUS} and {@link UPSTREAM_RATE_LIMITS}.
 */
const recordRequest = Effect.fnUntraced(function* (received: Queue.Queue<UpstreamRequest>) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
  const body = yield* httpServerRequest.text;

  yield* Queue.offer(received, {
    body,
    contentType: Option.getOrUndefined(Headers.get(httpServerRequest.headers, 'content-type')),
    method: httpServerRequest.method,
    url: httpServerRequest.url,
  });

  return HttpServerResponse.text('{}', {
    headers: {
      'retry-after': '60',
      'x-sentry-rate-limits': UPSTREAM_RATE_LIMITS,
    },
    status: UPSTREAM_STATUS,
  });
});

/**
 * Records a request into the queue and never answers it.
 */
const recordAndStall = (received: Queue.Queue<UpstreamRequest>) => {
  return recordRequest(received).pipe(Effect.andThen(Effect.never));
};

/**
 * A loopback HTTP server standing in for Sentry's ingestion, until the test's scope closes, that handles every request
 * with the given handler: its origin and the requests it received, in order.
 */
const upstreamWith = Effect.fnUntraced(function* (handle: (received: Queue.Queue<UpstreamRequest>) => Effect.Effect<HttpServerResponse.HttpServerResponse, HttpServerError.HttpServerError, HttpServerRequest.HttpServerRequest>) {
  const received = yield* Queue.unbounded<UpstreamRequest>();
  const port = yield* serveOnLoopback(handle(received));

  return {
    origin: `http://${LOOPBACK}:${port}`,
    received,
  };
});

/**
 * A stand-in for Sentry's ingestion that answers every request with {@link UPSTREAM_STATUS}.
 */
export const sentryUpstream = upstreamWith(recordRequest);

/**
 * A stand-in for Sentry's ingestion that records every request and never answers it, as a proxy that accepts the
 * connection and stalls.
 */
export const stalledUpstream = upstreamWith(recordAndStall);
