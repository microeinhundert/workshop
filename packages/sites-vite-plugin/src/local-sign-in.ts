import { Array, Effect, Option, Record, String } from 'effect';
import { type Cookies, Headers } from 'effect/http';

import { CALLBACK_PATH, isAuthPath, SIGN_IN_PATH, SIGN_OUT_PATH } from '#src/auth-routes.ts';
import { IDENTITY_HEADER_PREFIX, LOCAL_IDENTITY } from '#src/local-account.ts';
import { isSignedIn, type RequestCookies, requestCookies } from '#src/sign-in-cookie.ts';
import { signInExchange } from '#src/sign-in-exchange.ts';
import { bareAnswer, type HeaderEdit, SIGN_IN_OUTCOME, type SignInOutcome } from '#src/sign-in-outcome.ts';
import { isLoopback, requestPath, type RequestTarget, requestTarget, type SiteRequest } from '#src/site-request.ts';

/**
 * Removes every identity header the request brings, so that no client can claim a ChatGPT user itself.
 */
const identityRemovals = (request: SiteRequest): readonly HeaderEdit[] => {
  const names = Array.filter(Record.keys<string, string>(request.headers), String.startsWith(IDENTITY_HEADER_PREFIX));

  return Array.map(names, (name) => {
    return [name, Option.none()] as const;
  });
};

/**
 * Removes the sign-in cookie from the `Cookie` header the application receives, keeping its own cookies.
 */
const cookieEdits = (cookies: RequestCookies): readonly HeaderEdit[] => {
  if (Array.isReadonlyArrayEmpty(cookies.signIn)) {
    return [];
  }

  const remaining = Option.liftPredicate(Array.join(cookies.application, '; '), String.isNonEmpty);

  return [['cookie', remaining]];
};

/**
 * Sets the local account's identity headers for a signed-in browser.
 */
const identityEdits = (cookies: RequestCookies): readonly HeaderEdit[] => {
  if (!isSignedIn(cookies)) {
    return [];
  }

  return Array.map(LOCAL_IDENTITY, ([name, value]) => {
    return [name, Option.some(value)] as const;
  });
};

/**
 * Answers a request from this machine: the sign-in and sign-out paths sign the browser in or out, the callback is not
 * emulated, and any other request reaches the application without the sign-in cookie and, for a signed-in browser,
 * with the local account's identity headers.
 */
const loopbackOutcome = (request: SiteRequest, target: RequestTarget, secure: boolean): Effect.Effect<SignInOutcome, Cookies.CookiesError> => {
  const path = target.url.pathname;
  const cookies = requestCookies(Headers.get(request.headers, 'cookie'));

  if (path === CALLBACK_PATH) {
    return Effect.succeed(bareAnswer(501));
  }

  if (path === SIGN_IN_PATH || path === SIGN_OUT_PATH) {
    return signInExchange(request, target.url, secure);
  }

  return Effect.succeed(SIGN_IN_OUTCOME.Forward({ edits: [...identityRemovals(request), ...cookieEdits(cookies), ...identityEdits(cookies)] }));
};

/**
 * Emulates ChatGPT sign-in for one request to the development server. Identity headers a client sends are always
 * dropped. Only a request from this machine to a loopback host may sign in; any other request to a sign-in path is
 * refused, and any other request reaches the application signed out.
 */
export const localSignIn = (request: SiteRequest, secure: boolean): Effect.Effect<SignInOutcome, Cookies.CookiesError> => {
  const target = Option.filter(requestTarget(request, secure), (candidate) => {
    return isLoopback(request, candidate);
  });

  if (Option.isSome(target)) {
    return loopbackOutcome(request, target.value, secure);
  }

  if (isAuthPath(requestPath(request, requestTarget(request, secure)))) {
    return Effect.succeed(bareAnswer(403));
  }

  return Effect.succeed(SIGN_IN_OUTCOME.Forward({ edits: identityRemovals(request) }));
};
