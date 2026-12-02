import { Option } from 'effect';
import { Headers, type HttpMethod } from 'effect/http';

import type { SiteRequest } from '#src/features/sign-in/model/site-request.ts';

/**
 * Headers, method and client address of a test request; each defaults to a `GET` from this machine to `localhost`.
 */
export interface RequestOptions {
  readonly headers?: {
    readonly [key: string]: string;
  };
  readonly method?: HttpMethod.HttpMethod;
  readonly remoteAddress?: string;
}

/**
 * A request to the development server on `localhost:5173` for the given path and query.
 */
export const siteRequest = (url: string, options: RequestOptions = {}): SiteRequest => {
  return {
    headers: Headers.fromInput({
      host: 'localhost:5173',
      ...options.headers,
    }),
    method: Option.some(options.method ?? 'GET'),
    remoteAddress: Option.some(options.remoteAddress ?? '127.0.0.1'),
    url,
  };
};
