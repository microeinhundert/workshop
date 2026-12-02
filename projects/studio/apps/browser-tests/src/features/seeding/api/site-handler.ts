import type { Handler } from '@microeinhundert/studio-site/tests/helpers/worker-requests.ts';
import { Result, String } from 'effect';
import { Url } from 'effect/http';

import { SIGN_IN_COOKIE_NAME, SIGN_IN_COOKIE_VALUE } from '#src/features/site/model/sign-in-cookie.ts';

/**
 * The mock sign-in cookie as a request header carries it.
 */
export const SIGN_IN_COOKIE = `${SIGN_IN_COOKIE_NAME}=${SIGN_IN_COOKIE_VALUE}`;

/**
 * The headers of a forwarded request: the fixture's own, signed in as the local user and, where the fixture states
 * an origin, coming from the dev server's own origin so its same-origin check passes.
 */
const forwardedHeaders = (incoming: Request, siteOrigin: string) => {
  const headers = new Headers(incoming.headers);
  headers.set('cookie', SIGN_IN_COOKIE);

  if (headers.has('origin')) {
    headers.set('origin', siteOrigin);
  }

  return headers;
};

/**
 * A request handler for the Site's test helpers that forwards each fixture request through `send` (the platform's
 * `fetch`) to the running dev server, so the helpers write through the app instead of into a test bucket.
 */
export const siteHandler = (siteOrigin: string, send: typeof globalThis.fetch = fetch): Handler => {
  return (incoming) => {
    const target = Result.flatMap(Url.fromString(incoming.url), (url) => {
      return Url.fromString(String.concat(url.pathname, url.search), siteOrigin);
    });

    return Result.match(target, {
      onFailure: (cause) => {
        return Promise.reject(cause);
      },
      onSuccess: (url) => {
        return send(
          new Request(new Request(url, incoming), {
            headers: forwardedHeaders(incoming, siteOrigin),
          }),
        );
      },
    });
  };
};
