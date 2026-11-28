import { Array, HashSet, Option, pipe, Predicate, Result, String } from 'effect';
import { Headers, type HttpMethod, Url } from 'effect/http';

/**
 * A request to the development server as the sign-in emulation reads it.
 */
export interface SiteRequest {
  readonly headers: Headers.Headers;
  readonly method: Option.Option<HttpMethod.HttpMethod>;
  readonly remoteAddress: Option.Option<string>;
  readonly url: string;
}

/**
 * Where a request goes: the origin its `Host` header names and the URL it addresses on that origin.
 */
export interface RequestTarget {
  readonly authority: URL;
  readonly url: URL;
}

/**
 * Host names under which the development server is reached from this machine.
 */
const LOOPBACK_HOSTS = HashSet.make('localhost', '127.0.0.1', '::1');

/**
 * Socket addresses of a client on this machine.
 */
const LOOPBACK_ADDRESSES = HashSet.make('127.0.0.1', '::1', '::ffff:127.0.0.1');

/**
 * The origin and URL a request addresses, resolved against its `Host` header; none when either is malformed.
 */
export const requestTarget = (request: SiteRequest, secure: boolean): Option.Option<RequestTarget> => {
  const scheme = secure ? 'https' : 'http';

  return Headers.get(request.headers, 'host').pipe(
    Option.flatMap((host) => {
      return Result.getSuccess(Url.fromString(`${scheme}://${host}`));
    }),
    Option.flatMap((authority) => {
      return Option.map(Result.getSuccess(Url.fromString(request.url, authority)), (url) => {
        return {
          authority,
          url,
        };
      });
    }),
  );
};

/**
 * Whether the hostname of a request target is a loopback host.
 */
const hasLoopbackHostname: Predicate.Predicate<RequestTarget> = ({ authority }) => {
  return HashSet.has(LOOPBACK_HOSTS, pipe(authority.hostname, String.replaceAll(/^\[|\]$/gu, ''), String.toLowerCase));
};

/**
 * The check that the request came from a loopback address.
 */
const hasLoopbackPeer = (request: SiteRequest): Predicate.Predicate<RequestTarget> => {
  return () => {
    return Option.exists(request.remoteAddress, (address) => {
      return HashSet.has(LOOPBACK_ADDRESSES, address);
    });
  };
};

/**
 * Whether the URL of a request target has the origin its authority names.
 */
const isSameOrigin: Predicate.Predicate<RequestTarget> = ({ authority, url }) => {
  return url.origin === authority.origin;
};

/**
 * Whether a request comes from this machine to a loopback host name, and addresses that host rather than an absolute
 * URL of another origin.
 */
export const isLoopback = (request: SiteRequest, target: RequestTarget) => {
  return pipe(hasLoopbackHostname, Predicate.and(hasLoopbackPeer(request)), Predicate.and(isSameOrigin))(target);
};

/**
 * The path a request addresses: its URL's path, or the raw path before the query when the URL is malformed.
 */
export const requestPath = (request: SiteRequest, target: Option.Option<RequestTarget>) => {
  return Option.match(target, {
    onNone: () => {
      return pipe(
        request.url,
        String.split('?'),
        Array.head,
        Option.getOrElse(() => {
          return request.url;
        }),
      );
    },
    onSome: ({ url }) => {
      return url.pathname;
    },
  });
};
