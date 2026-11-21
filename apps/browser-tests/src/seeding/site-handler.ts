import type { Handler } from '@studio/site/tests/helpers/worker-requests.ts';
import { Result } from 'effect';
import { Url } from 'effect/http';

/**
 * The cookie of the dev server's mock sign-in; a request that carries it acts as the local user.
 */
export const SIGN_IN_COOKIE = '__sites_local_auth=1';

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
 * A request handler for the Site's test helpers that forwards each fixture request to the running dev server, so the
 * helpers write through the app instead of into a test bucket.
 */
export const siteHandler = (siteOrigin: string): Handler => {
  return (incoming) => {
    const target = Result.flatMap(Url.fromString(incoming.url), (url) => {
      return Url.fromString(`${url.pathname}${url.search}`, siteOrigin);
    });

    return Result.match(target, {
      onFailure: (cause) => {
        return Promise.reject(cause);
      },
      onSuccess: (url) => {
        return fetch(new Request(new Request(url, incoming), { headers: forwardedHeaders(incoming, siteOrigin) }));
      },
    });
  };
};
