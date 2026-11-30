import { Result } from 'effect';
import type { Cookies, HttpMethod } from 'effect/http';

import { requireSignInCookies, type SignInCookies } from '#src/features/sign-in/lib/sign-in-cookie.ts';

/**
 * Methods the sign-in path answers: a navigation only.
 */
const SIGN_IN_METHODS: readonly HttpMethod.HttpMethod[] = ['GET'];

/**
 * Methods the sign-out path answers: a navigation or a form post.
 */
const SIGN_OUT_METHODS: readonly HttpMethod.HttpMethod[] = ['GET', 'POST'];

/**
 * What a navigation to the sign-in or sign-out path does: the methods the path answers and the `Set-Cookie` value it
 * answers them with.
 */
export interface SignInAction {
  readonly cookie: string;
  readonly methods: readonly HttpMethod.HttpMethod[];
}

/**
 * What the sign-in emulation knows of the development server, settled once when it starts: whether it serves HTTPS,
 * and what its sign-in and sign-out paths do over that scheme.
 */
export interface SignInServer {
  readonly secure: boolean;
  readonly signIn: SignInAction;
  readonly signOut: SignInAction;
}

/**
 * The sign-in and sign-out actions over the given cookies.
 */
const signInActions = (secure: boolean, cookies: SignInCookies): SignInServer => {
  return {
    secure,
    signIn: {
      cookie: cookies.signIn,
      methods: SIGN_IN_METHODS,
    },
    signOut: {
      cookie: cookies.signOut,
      methods: SIGN_OUT_METHODS,
    },
  };
};

/**
 * The sign-in emulation's view of a development server that serves HTTPS or plain HTTP; fails when the sign-in cookies
 * cannot be written.
 */
export const requireSignInServer = (secure: boolean): Result.Result<SignInServer, Cookies.CookiesError> => {
  return Result.map(requireSignInCookies(secure), (cookies) => {
    return signInActions(secure, cookies);
  });
};
