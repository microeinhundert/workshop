import { encodeJson, type WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, Option, Predicate, Record, Schema, Tuple } from 'effect';
import { UrlParams } from 'effect/http';

import { ORIGIN, OWNER } from '#tests/helpers/addresses.ts';

/**
 * The signal of a request that is never aborted.
 */
const NEVER_ABORTED = new AbortController().signal;

/**
 * Whether a request body is a multipart form.
 */
const isFormData = Schema.is(Schema.instanceOf(FormData));

/**
 * Body of a fixture request: a multipart form, URL-encoded form parameters, or any JSON value.
 */
type RequestBody = FormData | UrlParams.UrlParams | WireValue;

/**
 * How a fixture request is sent.
 */
interface RequestOptions {
  readonly body?: RequestBody;
  readonly headers?: {
    readonly [key: string]: string;
  };
  readonly method?: string;
  readonly requestOrigin?: null | string;
  readonly signal?: AbortSignal;
  readonly user?: null | string;
}

/**
 * Answers one request the way the Worker does.
 */
export type Handler = (incoming: Request) => Promise<Response>;

/**
 * Content type matching a request body's encoding; multipart forms set their own boundary type.
 */
const contentType = (body: RequestBody): Option.Option<string> => {
  if (isFormData(body)) {
    return Option.none();
  }

  if (UrlParams.isUrlParams(body)) {
    return Option.some('application/x-www-form-urlencoded;charset=UTF-8');
  }

  return Option.some('application/json');
};

/**
 * Encodes a request body: multipart forms pass through, form parameters are URL-encoded and everything else is sent
 * as JSON.
 */
const encodeBody = (body: RequestBody) => {
  if (isFormData(body)) {
    return Effect.succeed<BodyInit>(body);
  }

  if (UrlParams.isUrlParams(body)) {
    return body.pipe(UrlParams.toString, Effect.succeed<BodyInit>);
  }

  return encodeJson(body);
};

/**
 * A header entry for a value that may be absent.
 */
const headerEntry = (name: string, value: Option.Option<string>) => {
  return Option.toArray(
    Option.map(value, (present) => {
      return Tuple.make(name, present);
    }),
  );
};

/**
 * Headers of a fixture request: content type, origin, extra headers and the signed-in user, later entries winning.
 */
const requestHeaders = ({ body, headers: extraHeaders = {}, requestOrigin = ORIGIN, user = OWNER }: RequestOptions) => {
  const headers = new Headers();

  const entries = [
    ...headerEntry('content-type', Option.flatMap(Option.fromUndefinedOr(body), contentType)),
    ...headerEntry('origin', Option.fromNullOr(requestOrigin)),
    ...Record.toEntries(extraHeaders),
    ...headerEntry('oai-authenticated-user-id', Option.fromNullOr(user)),
  ];

  Array.forEach(entries, ([name, value]) => {
    headers.set(name, value);
  });

  return headers;
};

/**
 * Request for a Studio path, sent as a signed-in user from the Studio origin; it carries a body only when one is given.
 */
const studioRequest = Effect.fn('studioRequest')(function* (path: string, options: RequestOptions) {
  const { body, method = 'POST', signal = NEVER_ABORTED } = options;
  const headers = requestHeaders(options);

  if (Predicate.isUndefined(body)) {
    return new Request(ORIGIN + path, {
      headers,
      method,
      signal,
    });
  }

  const encoded = yield* encodeBody(body);

  return new Request(ORIGIN + path, {
    body: encoded,
    headers,
    method,
    signal,
  });
});

/**
 * Sends a request to the Studio and succeeds with its response.
 */
export type Send = (path: string, options?: RequestOptions) => Effect.Effect<Response, Schema.SchemaError>;

/**
 * Sends fixture requests to a handler; the handler is the Worker's Promise-based entry point.
 */
export const createSend = (handler: Handler): Send => {
  return Effect.fn('Studio.send')(function* (path: string, options: RequestOptions = {}) {
    const request = yield* studioRequest(path, options);

    return yield* Effect.promise(() => {
      return handler(request);
    });
  });
};

/**
 * Opens Studio pages and files with GET.
 */
export const createGet = (send: Send) => {
  return (path: string, pageOptions: Omit<RequestOptions, 'body' | 'method'> = {}) => {
    return send(path, {
      ...pageOptions,
      method: 'GET',
    });
  };
};

/**
 * Asks for the headers of Studio pages and files with HEAD.
 */
export const createHead = (send: Send) => {
  return (path: string, pageOptions: Omit<RequestOptions, 'body' | 'method'> = {}) => {
    return send(path, {
      ...pageOptions,
      method: 'HEAD',
    });
  };
};
