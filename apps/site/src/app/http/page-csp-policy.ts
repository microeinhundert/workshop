import { Array, Effect, pipe, String, Tuple } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { Base64 } from 'effect/encoding';
import { HttpServerResponse } from 'effect/http';

/**
 * How many random bytes a request's nonce is made of.
 */
const NONCE_BYTES = 16;

/**
 * A fresh nonce for one request's document: random bytes in Base64, which only its own script and style tags carry.
 */
export const newNonce = Effect.gen(function* () {
  const random = yield* SecureRandom.SecureRandom;
  const bytes = yield* random.randomBytes(NONCE_BYTES);

  return Base64.encode(bytes);
});

/**
 * The page policy's directives in the order they are sent: only same-origin resources plus this request's nonce-tagged
 * scripts and styles.
 */
const pageDirectives = (nonce: string) => {
  return [
    Tuple.make('base-uri', ["'none'"]),
    Tuple.make('connect-src', ["'self'"]),
    Tuple.make('default-src', ["'none'"]),
    Tuple.make('form-action', ["'self'"]),
    Tuple.make('frame-ancestors', ["'self'"]),
    Tuple.make('img-src', ["'self'"]),
    Tuple.make('script-src', [`'nonce-${nonce}'`, "'self'"]),
    Tuple.make('style-src', [`'nonce-${nonce}'`]),
    Tuple.make('style-src-attr', ["'unsafe-inline'"]),
  ];
};

/**
 * The page policy as its `Content-Security-Policy` header value.
 */
export const pagePolicy = (nonce: string) => {
  return pipe(
    pageDirectives(nonce),
    Array.map(([name, values]) => {
      return Array.join([name, ...values], ' ');
    }),
    Array.join('; '),
  );
};

/**
 * Whether a response is an HTML document, which the page policy protects.
 */
const isHtmlDocument = (response: HttpServerResponse.HttpServerResponse) => {
  const mediaType = pipe(response.headers['content-type'] ?? '', String.split(';'), Array.headNonEmpty);

  return pipe(mediaType, String.trim, String.toLowerCase) === 'text/html';
};

/**
 * Protects an HTML document with the page policy of its request's nonce; any other response, and a 304 that reuses a
 * cached document whose nonce this one would not match, is left as it is.
 */
export const withPagePolicy = (response: HttpServerResponse.HttpServerResponse, nonce: string) => {
  if (!isHtmlDocument(response) || response.status === 304) {
    return response;
  }

  return HttpServerResponse.appendHeader(response, 'content-security-policy', pagePolicy(nonce));
};
