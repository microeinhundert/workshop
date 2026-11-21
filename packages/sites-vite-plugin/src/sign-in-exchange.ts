import { Array, Option, String } from 'effect';
import { Headers, Url, UrlParams } from 'effect/http';

import { returnPath } from '#src/return-path.ts';
import { bareAnswer, PRIVATE_NO_STORE, SIGN_IN_OUTCOME, type SignInOutcome } from '#src/sign-in-outcome.ts';
import type { SignInAction } from '#src/sign-in-server.ts';
import type { SiteRequest } from '#src/site-request.ts';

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
  return Array.some(String.split(/[;,]/u)(value), (part) => {
    return String.toLowerCase(String.trim(part)) === 'prefetch';
  });
};

/**
 * Whether the request is a speculative prefetch, which must not change the sign-in state.
 */
const isPrefetch = (request: SiteRequest) => {
  const purposes = Array.getSomes([Headers.get(request.headers, 'purpose'), Headers.get(request.headers, 'sec-purpose')]);

  return Headers.has(request.headers, 'next-router-prefetch') || Option.contains(Headers.get(request.headers, 'x-middleware-prefetch'), '1') || Array.some(purposes, declaresPrefetch);
};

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
