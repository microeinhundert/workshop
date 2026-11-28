import { pipe, Predicate, String } from 'effect';

/**
 * One redirected destination: requests to a host with this suffix are answered by the stand-in below this path.
 */
interface OutboundRedirect {
  readonly hostSuffix: string;
  readonly pathPrefix: string;
}

/**
 * Where the Worker's outbound requests go in browser testing: the stand-in's origin and the hosts it answers for.
 */
interface OutboundRedirects {
  readonly redirects: readonly OutboundRedirect[];
  readonly standInOrigin: string;
}

/**
 * Whether a hostname is the redirected domain itself or one of its subdomains.
 */
const isRedirectedHost = (hostname: string, hostSuffix: string) => {
  return hostname === hostSuffix || pipe(hostname, String.endsWith(`.${hostSuffix}`));
};

/**
 * The failure of a request to a host no stand-in answers for; it never leaves the machine.
 */
const blocked = (url: URL) => {
  return Promise.reject(new TypeError(`Browser testing blocked an outbound request to ${url.host}`));
};

/**
 * A `fetch` for the Worker under browser testing: a request to a redirected host is sent to the stand-in with its
 * method, headers, body, path and query, and every other request is refused. This module runs inside workerd, loaded
 * by the Site's dev server, so it uses only Web APIs and imports nothing.
 */
export const redirectedFetch = (upstream: typeof globalThis.fetch, { redirects, standInOrigin }: OutboundRedirects): typeof globalThis.fetch => {
  return (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);

    const redirect = redirects.find(({ hostSuffix }) => {
      return isRedirectedHost(url.hostname, hostSuffix);
    });

    if (Predicate.isUndefined(redirect)) {
      return blocked(url);
    }

    return upstream(new Request(new URL(pipe(redirect.pathPrefix, String.concat(url.pathname), String.concat(url.search)), standInOrigin), request));
  };
};
