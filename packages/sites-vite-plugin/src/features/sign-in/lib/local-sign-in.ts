import { Array, Match, Option, Record, String, Tuple } from 'effect';
import { Headers } from 'effect/http';

import { isSignedIn, type RequestCookies, requestCookies } from '#src/features/sign-in/lib/sign-in-cookie.ts';
import { signInExchange } from '#src/features/sign-in/lib/sign-in-exchange.ts';
import type { SignInServer } from '#src/features/sign-in/lib/sign-in-server.ts';
import { CALLBACK_PATH, isAuthPath, SIGN_IN_PATH, SIGN_OUT_PATH } from '#src/features/sign-in/model/auth-routes.ts';
import { IDENTITY_HEADER_PREFIX, LOCAL_IDENTITY } from '#src/features/sign-in/model/local-account.ts';
import { bareAnswer, type HeaderEdit, SIGN_IN_OUTCOME, type SignInOutcome } from '#src/features/sign-in/model/sign-in-outcome.ts';
import { isLoopback, requestPath, type RequestTarget, requestTarget, type SiteRequest } from '#src/features/sign-in/model/site-request.ts';

/**
 * Removes every identity header the request brings, so that no client can claim a ChatGPT user itself.
 */
const identityRemovals = (request: SiteRequest): readonly HeaderEdit[] => {
  const names = Array.filter(Record.keys<string, string>(request.headers), String.startsWith(IDENTITY_HEADER_PREFIX));

  return Array.map(names, (name) => {
    return Tuple.make(name, Option.none());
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
    return Tuple.make(name, Option.some(value));
  });
};

/**
 * Answers a request from this machine: the sign-in and sign-out paths sign the browser in or out, the callback is not
 * emulated, and any other request reaches the application without the sign-in cookie and, for a signed-in browser,
 * with the local account's identity headers.
 */
const loopbackOutcome = (request: SiteRequest, target: RequestTarget, server: SignInServer): SignInOutcome => {
  return Match.value(target.url.pathname).pipe(
    Match.when(CALLBACK_PATH, () => {
      return bareAnswer(501);
    }),
    Match.when(SIGN_IN_PATH, () => {
      return signInExchange(request, target.url, server.signIn);
    }),
    Match.when(SIGN_OUT_PATH, () => {
      return signInExchange(request, target.url, server.signOut);
    }),
    Match.orElse(() => {
      const cookies = requestCookies(Headers.get(request.headers, 'cookie'));

      return SIGN_IN_OUTCOME.Forward({
        edits: [...identityRemovals(request), ...cookieEdits(cookies), ...identityEdits(cookies)],
      });
    }),
  );
};

/**
 * Emulates ChatGPT sign-in for one request to the development server. Identity headers a client sends are always
 * dropped. Only a request from this machine to a loopback host may sign in; any other request to a sign-in path is
 * refused, and any other request reaches the application signed out.
 */
export const localSignIn = (request: SiteRequest, server: SignInServer): SignInOutcome => {
  const target = requestTarget(request, server.secure);

  if (Option.isSome(target) && isLoopback(request, target.value)) {
    return loopbackOutcome(request, target.value, server);
  }

  if (isAuthPath(requestPath(request, target))) {
    return bareAnswer(403);
  }

  return SIGN_IN_OUTCOME.Forward({
    edits: identityRemovals(request),
  });
};
