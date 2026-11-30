import { COMMONS_IMAGE_HOSTS } from '@studio/image-search/features/commons/model/commons-image-hosts.ts';
import { OPENVERSE_IMAGE_HOSTS } from '@studio/image-search/features/openverse/model/openverse-image-hosts.ts';
import { Array, Effect, Function, Option, pipe, String, Tuple } from 'effect';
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
  const secureRandom = yield* SecureRandom.SecureRandom;
  const bytes = yield* secureRandom.randomBytes(NONCE_BYTES);

  return Base64.encode(bytes);
});

/**
 * The Effect UI DevTools server the page reaches: under `vp dev` with the DevTools on only.
 */
const DEVTOOLS_SERVER = Option.liftPredicate(import.meta.env.STUDIO_DEVTOOLS_SERVER, () => {
  return import.meta.env.STUDIO_DEVTOOLS === 'true';
});

/**
 * The origins the DevTools overlay connects to: the DevTools server over HTTP and over its WebSockets.
 */
const devToolsSources = (server: Option.Option<string>) => {
  return Option.match(server, {
    onNone: Function.constant(Array.empty<string>()),
    onSome: (url) => {
      return [url, pipe(url, String.replace(/^http/u, 'ws'))];
    },
  });
};

/**
 * The style sources: this request's nonce-tagged styles, or under `vp dev` with the DevTools on, same-origin and inline
 * styles, which the DevTools overlay writes into the frame it renders in, a frame that inherits this policy. A nonce in
 * the list would turn `'unsafe-inline'` off.
 */
const styleSources = (nonce: string, devTools: Option.Option<string>) => {
  return Option.match(devTools, {
    onNone: () => {
      return [`'nonce-${nonce}'`];
    },
    onSome: Function.constant(["'self'", "'unsafe-inline'"]),
  });
};

/**
 * The image sources besides same-origin ones: under `vp dev` with the DevTools on, the `data:` URLs of the overlay's
 * icons.
 */
const devToolsImages = (devTools: Option.Option<string>) => {
  return Option.match(devTools, {
    onNone: Function.constant(Array.empty<string>()),
    onSome: Function.constant(['data:']),
  });
};

/**
 * The image hosts of the snapshot providers, allowed by exact host, so the Snapshot Finder's previews load from them.
 */
const SNAPSHOT_IMAGE_SOURCES = Array.map([...COMMONS_IMAGE_HOSTS, ...OPENVERSE_IMAGE_HOSTS], (host) => {
  return `https://${host}`;
});

/**
 * The page policy's directives in the order they are sent: only same-origin resources plus this request's nonce-tagged
 * scripts and styles and the snapshot providers' image hosts; under `vp dev` with the DevTools on, the DevTools
 * server, inline styles and `data:` images as well.
 */
const pageDirectives = (nonce: string, devTools: Option.Option<string>) => {
  return [
    Tuple.make('base-uri', ["'none'"]),
    Tuple.make('connect-src', ["'self'", ...devToolsSources(devTools)]),
    Tuple.make('default-src', ["'none'"]),
    Tuple.make('form-action', ["'self'"]),
    Tuple.make('frame-ancestors', ["'self'"]),
    Tuple.make('img-src', ["'self'", ...SNAPSHOT_IMAGE_SOURCES, ...devToolsImages(devTools)]),
    Tuple.make('script-src', [`'nonce-${nonce}'`, "'self'"]),
    Tuple.make('style-src', styleSources(nonce, devTools)),
    Tuple.make('style-src-attr', ["'unsafe-inline'"]),
  ];
};

/**
 * The page policy as its `Content-Security-Policy` header value, for the given DevTools server.
 */
export const pagePolicy = (nonce: string, devTools: Option.Option<string>) => {
  return pipe(
    pageDirectives(nonce, devTools),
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

  return HttpServerResponse.appendHeader(response, 'content-security-policy', pagePolicy(nonce, DEVTOOLS_SERVER));
};
