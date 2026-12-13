import { Duration, Effect, Option, String } from 'effect';
import { Headers, HttpClient, HttpClientRequest, HttpMethod, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { serveOnLoopback } from '#src/app/vite/loopback-server.ts';

/**
 * The headers that describe one connection rather than the message (RFC 9110, section 7.6.1), with its length and
 * host, which each side of the relay sets for itself. Undici refuses a request that carries some of them.
 */
const CONNECTION_HEADERS = ['connection', 'content-length', 'expect', 'host', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade'];

/**
 * The status the relay answers with when it cannot pass the request on: the upstream cannot be reached, or the method
 * is not one an HTTP client sends.
 */
const BAD_GATEWAY = 502;

/**
 * How long the relay waits for the upstream's whole answer, its body included, before it answers {@link BAD_GATEWAY}:
 * a proxy that accepts the connection and stalls would otherwise hold the Worker's request, and the dev server's close,
 * for as long as Undici waits.
 */
export const FORWARD_TIMEOUT = Duration.seconds(30);

/**
 * Sends the request being served to the same path and query on the upstream origin, with its method, headers and body,
 * and answers with the upstream's status, headers (its rate limits among them) and body, or with {@link BAD_GATEWAY}.
 */
const forwardTo = Effect.fnUntraced(
  function* (upstream: string) {
    const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
    const method = yield* Effect.fromOption(Option.liftPredicate(httpServerRequest.method, HttpMethod.isHttpMethod));
    const body = yield* httpServerRequest.arrayBuffer;
    const contentType = Option.getOrUndefined(Headers.get(httpServerRequest.headers, 'content-type'));

    const response = yield* HttpClientRequest.make(method)(String.concat(upstream, httpServerRequest.url)).pipe(
      HttpClientRequest.setHeaders(Headers.removeMany(httpServerRequest.headers, CONNECTION_HEADERS)),
      HttpClientRequest.bodyUint8Array(new Uint8Array(body), contentType),
      HttpClient.execute,
    );

    const answer = yield* response.arrayBuffer;

    return HttpServerResponse.uint8Array(new Uint8Array(answer), {
      contentType: Option.getOrUndefined(Headers.get(response.headers, 'content-type')),
      headers: Headers.removeMany(response.headers, CONNECTION_HEADERS),
      status: response.status,
    });
  },
  Effect.timeout(FORWARD_TIMEOUT),
  Effect.orElseSucceed(() => {
    return HttpServerResponse.empty({
      status: BAD_GATEWAY,
    });
  }),
);

/**
 * Serves, on a free loopback port until the scope closes, a relay that forwards every request to the same path on the
 * upstream origin through the `HttpClient` it is given, and returns the port. It logs nothing: a request carries the
 * Sentry key, and its body an envelope.
 */
export const sentryRelay = Effect.fnUntraced(function* (upstream: string) {
  const port = yield* serveOnLoopback(forwardTo(upstream));

  return {
    port,
  };
});
