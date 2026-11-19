import { Effect, Option, Record, Schema } from 'effect';

import { ORIGIN, OWNER } from './addresses.ts';
import { encodeJson, type WireValue } from './wire.ts';

/**
 * Body of a fixture request: a native form, or any JSON value.
 */
export type RequestBody = FormData | URLSearchParams | WireValue;

/**
 * Whether a request body is a multipart form.
 */
const isFormData = Schema.is(Schema.instanceOf(FormData));

/**
 * Whether a request body is a URL-encoded form.
 */
const isUrlEncodedForm = Schema.is(Schema.instanceOf(URLSearchParams));

/**
 * How a fixture request is sent.
 */
export interface RequestOptions {
  readonly body?: RequestBody;
  readonly headers?: Record.ReadonlyRecord<string, string>;
  readonly method?: string;
  readonly requestOrigin?: null | string;
  readonly user?: null | string | undefined;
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

  if (isUrlEncodedForm(body)) {
    return Option.some('application/x-www-form-urlencoded;charset=UTF-8');
  }

  return Option.some('application/json');
};

/**
 * Encodes a request body; forms pass through and everything else is sent as JSON.
 */
const encodeBody = (body: RequestBody) => {
  if (isUrlEncodedForm(body) || isFormData(body)) {
    return Effect.succeed<BodyInit>(body);
  }

  return encodeJson(body);
};

/**
 * Headers of a fixture request: content type, origin, extra headers and the signed-in user, later entries winning.
 */
const requestHeaders = ({ body, headers: extraHeaders = {}, requestOrigin = ORIGIN, user = OWNER }: RequestOptions) => {
  const headers = new Headers();

  if (body !== undefined) {
    Option.map(contentType(body), (type) => {
      headers.set('content-type', type);
    });
  }

  if (requestOrigin !== null) {
    headers.set('origin', requestOrigin);
  }

  for (const [name, value] of Record.toEntries(extraHeaders)) {
    headers.set(name, value);
  }

  if (user !== null) {
    headers.set('oai-authenticated-user-id', user);
  }

  return headers;
};

/**
 * Request for a Studio path, sent as a signed-in user from the Studio origin; it carries a body only when one is given.
 */
const studioRequest = Effect.fn('studioRequest')(function* (path: string, options: RequestOptions) {
  const { body, method = 'POST' } = options;
  const headers = requestHeaders(options);

  if (body === undefined) {
    return new Request(ORIGIN + path, { headers, method });
  }

  const encoded = yield* encodeBody(body);

  return new Request(ORIGIN + path, { body: encoded, headers, method });
});

/**
 * Sends fixture requests to a handler; the handler is the Worker's Promise-based entry point.
 */
export const createSend = (handler: Handler) => {
  return Effect.fn('Studio.send')(function* (path: string, options: RequestOptions = {}) {
    const request = yield* studioRequest(path, options);

    return yield* Effect.promise(() => {
      return handler(request);
    });
  });
};

/**
 * Sends a request to the Studio and succeeds with its response.
 */
export type Send = ReturnType<typeof createSend>;

/**
 * Opens Studio pages and files with GET.
 */
export const createGet = (send: Send) => {
  return (path: string, pageOptions: Omit<RequestOptions, 'body' | 'method'> = {}) => {
    return send(path, { ...pageOptions, method: 'GET' });
  };
};

/**
 * Text of a Studio response body.
 */
export const responseText = (response: Response) => {
  return Effect.promise(() => {
    return response.text();
  });
};

/**
 * Bytes of a Studio response body.
 */
export const responseBytes = (response: Response) => {
  return Effect.map(
    Effect.promise(() => {
      return response.arrayBuffer();
    }),
    (buffer) => {
      return new Uint8Array(buffer);
    },
  );
};

/**
 * JSON body of a Studio response, decoded through the schema of its wire shape.
 */
export const responseJson = Effect.fn('responseJson')(function* <Body, Encoded>(response: Response, schema: Schema.Codec<Body, Encoded>) {
  const text = yield* responseText(response);

  return yield* Schema.decodeEffect(Schema.fromJsonString(schema))(text);
});
