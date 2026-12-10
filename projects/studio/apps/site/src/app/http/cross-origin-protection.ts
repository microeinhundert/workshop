import { Array, Effect, Function, Match, Option, pipe, Predicate, Result, String, Struct } from 'effect';
import { Headers, HttpServerRequest, type HttpServerResponse, Url } from 'effect/http';

import { errorResponse } from '#src/app/http/error-responses.ts';
import { fetchMetadata } from '#src/app/http/fetch-metadata.ts';
import { ForbiddenError } from '#src/app/http/inbound-failures.ts';

/**
 * The methods that never change anything, so a cross-origin page may send them.
 */
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/**
 * A header's value, trimmed; an empty one counts as absent.
 */
const headerValue = (headers: Headers.Headers, name: string) => {
  return pipe(Headers.get(headers, name), Option.map(String.trim), Option.filter(String.isNonEmpty));
};

/**
 * The host of an `Origin` header, none when it is not an origin: it names no host or carries credentials.
 */
const hostOfOrigin = (origin: string) => {
  return pipe(
    Url.fromString(origin),
    Result.getSuccess,
    Option.filter(
      Predicate.Struct({
        host: String.isNonEmpty,
        password: String.isEmpty,
        username: String.isEmpty,
      }),
    ),
    Option.map(Struct.get('host')),
  );
};

/**
 * Whether a browser that sends no `Sec-Fetch-Site` header sent the request from another origin: its `Origin` header
 * does not name the host the request is for.
 */
const isOriginMismatch = (headers: Headers.Headers, host: string) => {
  return Option.match(headerValue(headers, 'origin'), {
    onNone: Function.constFalse,
    onSome: (origin) => {
      return !Option.contains(hostOfOrigin(origin), host);
    },
  });
};

/**
 * Whether a request from a browser that sends no `Sec-Fetch-Site` header comes from another origin, by its `Origin`
 * header; a request whose own address does not parse is taken as cross-origin.
 */
const isCrossOriginByOrigin = (request: HttpServerRequest.HttpServerRequest) => {
  const host = pipe(Url.fromString(request.originalUrl), Result.getSuccess, Option.map(Struct.get('host')));

  return Option.match(host, {
    onNone: Function.constTrue,
    onSome: (requestHost) => {
      return isOriginMismatch(request.headers, requestHost);
    },
  });
};

/**
 * Whether a request that changes things comes from another origin, as the browser says in `Sec-Fetch-Site` or, for an
 * old browser that does not, by its `Origin` header. A request that names neither (not from a browser) passes.
 */
const isCrossOriginWrite = (request: HttpServerRequest.HttpServerRequest) => {
  if (Array.contains(SAFE_METHODS, request.method)) {
    return false;
  }

  const site = Option.getOrElse(fetchMetadata(request.headers, 'sec-fetch-site'), Function.constant(''));

  return Match.value(site).pipe(
    Match.whenOr('same-origin', 'none', Function.constFalse),
    Match.when(String.isNonEmpty, Function.constTrue),
    Match.orElse(() => {
      return isCrossOriginByOrigin(request);
    }),
  );
};

/**
 * Cross-origin protection: a request that changes things is answered with a 403 unless it comes from the Studio's own
 * origin, so no other site can drive the Studio's forms, RPCs or tools with the user's session. Every path is guarded,
 * the ones the Worker does not serve too.
 */
export const protectFromCrossOrigin = Effect.fnUntraced(function* <Failure, Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

  if (isCrossOriginWrite(httpServerRequest)) {
    return errorResponse(ForbiddenError.make());
  }

  return yield* handler;
});
