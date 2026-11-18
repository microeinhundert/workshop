import { Option, Record } from 'effect';

import { ORIGIN, OWNER } from './addresses.ts';
import { encodeJson, type WireValue } from './wire.ts';

/**
 * Body of a fixture request: a native form, or any JSON value.
 */
export type RequestBody = FormData | URLSearchParams | WireValue;

/**
 * How a fixture request is sent.
 */
export interface RequestOptions {
  readonly body?: RequestBody;
  readonly headers?: Record.ReadonlyRecord<string, string>;
  readonly method?: string;
  readonly requestOrigin?: string;
  readonly user?: null | string;
}

/**
 * Answers one request the way the Worker does.
 */
export type Handler = (incoming: Request) => Promise<Response>;

/**
 * Sends a request to the Studio and resolves with its response.
 */
export type Send = (path: string, options?: RequestOptions) => Promise<Response>;

/**
 * Content type matching a request body's encoding; multipart forms set their own boundary type.
 */
const contentType = (body: RequestBody): Option.Option<string> => {
  if (body instanceof FormData) {
    return Option.none();
  }

  if (body instanceof URLSearchParams) {
    return Option.some('application/x-www-form-urlencoded;charset=UTF-8');
  }

  return Option.some('application/json');
};

/**
 * Encodes a request body; forms pass through and everything else is sent as JSON.
 */
const encodeBody = (body: RequestBody): BodyInit => {
  if (body instanceof URLSearchParams || body instanceof FormData) {
    return body;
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

  headers.set('origin', requestOrigin);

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
const studioRequest = (path: string, options: RequestOptions) => {
  const { body, method = 'POST' } = options;
  const headers = requestHeaders(options);

  if (body === undefined) {
    return new Request(ORIGIN + path, { headers, method });
  }

  return new Request(ORIGIN + path, { body: encodeBody(body), headers, method });
};

/**
 * Sends fixture requests to a handler.
 */
export const createSend = (handler: Handler): Send => {
  return async (path, options = {}) => {
    return await handler(studioRequest(path, options));
  };
};

/**
 * Opens Studio pages and files with GET.
 */
export const createGet = (send: Send) => {
  return async (path: string, pageOptions: Omit<RequestOptions, 'body' | 'method'> = {}) => {
    return await send(path, { ...pageOptions, method: 'GET' });
  };
};
