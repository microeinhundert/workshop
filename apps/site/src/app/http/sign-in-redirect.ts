import { Effect, Option, Predicate, String } from 'effect';
import { HttpServerRequest, HttpServerResponse, UrlParams } from 'effect/http';

import { PRIVATE_UNCACHED } from '#src/app/http/cache-policies.ts';
import { requestUrl } from '#src/app/http/chatgpt-identity.ts';
import { fetchMetadata } from '#src/app/http/fetch-metadata.ts';
import type { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import type { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The path at which the Sites platform signs a visitor in with ChatGPT and then returns them to `return_to`.
 */
const SIGN_IN_PATH = '/signin-with-chatgpt';

/**
 * Whether a request is a person opening a URL in the browser, as `Sec-Fetch-Mode` tells it: a page or a file they can
 * be returned to once signed in, rather than a script's call or an image a page loads.
 */
const isNavigation = (request: HttpServerRequest.HttpServerRequest) => {
  return request.method === 'GET' && Option.contains(fetchMetadata(request.headers, 'sec-fetch-mode'), 'navigate');
};

/**
 * The sign-in URL that returns to the given path and query once the visitor is signed in.
 */
const signInLocation = (returnTo: string) => {
  return `${SIGN_IN_PATH}?${UrlParams.toString({
    return_to: returnTo,
  })}`;
};

/**
 * Answers the failure to read a request's signed-in user: a navigation that is not signed in is redirected through the
 * platform's sign-in, which returns the visitor to the URL they opened, as one opened from the ChatGPT widget in a
 * browser without a session; any other request, and any other failure, keeps its failure.
 */
export const signInFirst = Effect.fnUntraced(function* (failure: AuthenticationError | ValidationError) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

  if (!Predicate.isTagged(failure, 'AuthenticationError') || !isNavigation(httpServerRequest)) {
    return yield* failure;
  }

  const url = yield* requestUrl;

  return HttpServerResponse.redirect(signInLocation(String.concat(url.pathname, url.search)), {
    headers: {
      'cache-control': PRIVATE_UNCACHED,
    },
    status: 303,
  });
});
