import type { Handler } from 'flux-person-compose-studio/tests/helpers/worker-requests.ts';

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
    const url = new URL(incoming.url);
    const target = new URL(`${url.pathname}${url.search}`, siteOrigin);

    return fetch(new Request(new Request(target, incoming), { headers: forwardedHeaders(incoming, siteOrigin) }));
  };
};
