import { Array, Option, pipe, Predicate, String } from 'effect';
import { Headers, Url, UrlParams } from 'effect/http';

import { returnPath } from '#src/features/sign-in/lib/return-path.ts';
import type { SignInAction } from '#src/features/sign-in/lib/sign-in-server.ts';
import { bareAnswer, PRIVATE_NO_STORE, SIGN_IN_OUTCOME, type SignInOutcome } from '#src/features/sign-in/model/sign-in-outcome.ts';
import type { SiteRequest } from '#src/features/sign-in/model/site-request.ts';

/**
 * Query parameter naming the path a sign-in or sign-out returns to.
 */
const RETURN_TO = 'return_to';

/**
 * Whether the request comes from another origin or another site, which may not sign the browser in or out.
 */
const isCrossSite = (request: SiteRequest, url: URL) => {
  const foreignOrigin = Option.exists(Headers.get(request.headers, 'origin'), (origin) => {
    return origin !== url.origin;
  });

  return foreignOrigin || Option.contains(Headers.get(request.headers, 'sec-fetch-site'), 'cross-site');
};

/**
 * Whether a `Purpose` or `Sec-Purpose` value declares a prefetch.
 */
const declaresPrefetch = (value: string) => {
  return Array.some(String.split(value, /[;,]/u), (part) => {
    return String.toLowerCase(String.trim(part)) === 'prefetch';
  });
};

/**
 * Whether the request carries the `Next-Router-Prefetch` header.
 */
const hasRouterPrefetchHeader: Predicate.Predicate<SiteRequest> = ({ headers }) => {
  return Headers.has(headers, 'next-router-prefetch');
};

/**
 * Whether the request carries `X-Middleware-Prefetch: 1`.
 */
const hasMiddlewarePrefetchHeader: Predicate.Predicate<SiteRequest> = ({ headers }) => {
  return Option.contains(Headers.get(headers, 'x-middleware-prefetch'), '1');
};

/**
 * Whether the `Purpose` or `Sec-Purpose` header of the request declares a prefetch.
 */
const hasPrefetchPurpose: Predicate.Predicate<SiteRequest> = ({ headers }) => {
  return Array.some(Array.getSomes([Headers.get(headers, 'purpose'), Headers.get(headers, 'sec-purpose')]), declaresPrefetch);
};

/**
 * Whether the request is a speculative prefetch, which must not change the sign-in state.
 */
const isPrefetch: Predicate.Predicate<SiteRequest> = pipe(hasRouterPrefetchHeader, Predicate.or(hasMiddlewarePrefetchHeader), Predicate.or(hasPrefetchPurpose));

/**
 * The answer to a request the sign-in or sign-out path does not act on: one from another site, a prefetch, or a method
 * the path does not allow, answered with the methods it does. None for a request it acts on.
 */
const refusalOf = (request: SiteRequest, url: URL, { methods }: SignInAction): Option.Option<SignInOutcome> => {
  if (isCrossSite(request, url)) {
    return Option.some(bareAnswer(403));
  }

  if (isPrefetch(request)) {
    return Option.some(bareAnswer(204));
  }

  const allowed = Option.exists(request.method, (method) => {
    return Array.contains(methods, method);
  });

  if (!allowed) {
    return Option.some(
      SIGN_IN_OUTCOME.Respond({
        headers: {
          ...PRIVATE_NO_STORE,
          allow: Array.join(methods, ', '),
        },
        status: 405,
      }),
    );
  }

  return Option.none();
};

/**
 * Signs the browser in or out on a navigation to the sign-in or sign-out path and redirects it back to the requested
 * return path: `303 See Other` after a form post, `302 Found` otherwise. Requests from another site are refused,
 * prefetches are answered without effect and other methods are rejected with the methods the path allows.
 */
export const signInExchange = (request: SiteRequest, url: URL, action: SignInAction): SignInOutcome => {
  const refusal = refusalOf(request, url, action);

  if (Option.isSome(refusal)) {
    return refusal.value;
  }

  const location = returnPath(UrlParams.getFirst(Url.urlParams(url), RETURN_TO));
  const status = Option.contains(request.method, 'POST') ? 303 : 302;

  return SIGN_IN_OUTCOME.Respond({
    headers: {
      ...PRIVATE_NO_STORE,
      location,
      'set-cookie': action.cookie,
    },
    status,
  });
};
