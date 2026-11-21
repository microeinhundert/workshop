import { Result } from 'effect';
import type { Cookies } from 'effect/http';

import { type SignInCookies, signInCookies } from '#src/sign-in-cookie.ts';

/**
 * What the sign-in emulation knows of the development server, settled once when it starts: whether it serves HTTPS,
 * and the `Set-Cookie` values that sign the browser in and out over that scheme.
 */
export interface SignInServer {
  readonly cookies: SignInCookies;
  readonly secure: boolean;
}

/**
 * The sign-in emulation's view of a development server that serves HTTPS or plain HTTP; fails when the sign-in cookies
 * cannot be written.
 */
export const signInServer = (secure: boolean): Result.Result<SignInServer, Cookies.CookiesError> => {
  return Result.map(signInCookies(secure), (cookies) => {
    return { cookies, secure };
  });
};
