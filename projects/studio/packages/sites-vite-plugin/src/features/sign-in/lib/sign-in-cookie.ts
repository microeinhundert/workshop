import { Array, Filter, Option, pipe, Predicate, Result, String } from 'effect';
import { Cookies } from 'effect/http';

/**
 * Cookie that marks the browser as signed in to the local account.
 */
const SIGN_IN_COOKIE = '__sites_local_auth';

/**
 * Value of the sign-in cookie while the browser is signed in.
 */
const SIGNED_IN = '1';

/**
 * The name and the value of a cookie, neither of which changes.
 */
interface CookiePair {
  readonly name: string;
  readonly value: string;
}

/**
 * The cookie a browser carries while it is signed in to the local account, for a tool that starts a browser signed
 * in, or forwards a request as the local account, without going through the sign-in path.
 */
export const LOCAL_SIGN_IN_COOKIE: CookiePair = {
  name: SIGN_IN_COOKIE,
  value: SIGNED_IN,
};

/**
 * Prefix of the sign-in cookie's pair in a `Cookie` header.
 */
const SIGN_IN_PAIR = `${SIGN_IN_COOKIE}=`;

/**
 * The cookies of a request, split into the values of the sign-in cookie and the application's own cookie pairs, kept
 * verbatim. `Cookies.parseHeader` does not fit: it keeps one value per name and decodes the pairs it keeps.
 */
export interface RequestCookies {
  readonly application: readonly string[];
  readonly signIn: readonly string[];
}

/**
 * The value of a sign-in cookie pair, or the pair itself as the failure when it belongs to the application.
 */
const requireSignInValue = (pair: string) => {
  if (!pipe(pair, String.startsWith(SIGN_IN_PAIR))) {
    return Result.fail(pair);
  }

  return Result.succeed(pipe(pair, String.slice(SIGN_IN_PAIR.length)));
};

/**
 * Splits a request's `Cookie` header into the sign-in cookie's values and the application's cookie pairs.
 */
export const requestCookies = (header: Option.Option<string>): RequestCookies => {
  const pairs = Option.match(header, {
    onNone: Array.empty<string>,
    onSome: (value) => {
      return Array.filterMap(String.split(value, ';'), (pair) => {
        return pipe(pair, String.trim, Filter.fromPredicate(String.isNonEmpty));
      });
    },
  });

  const [signIn, application] = Array.partition(pairs, requireSignInValue);

  return {
    application,
    signIn,
  };
};

/**
 * Whether the request carries exactly one sign-in cookie, and that one marks the browser signed in.
 */
export const isSignedIn = (cookies: RequestCookies) => {
  return Predicate.isTupleOf(cookies.signIn, 1) && Array.contains(cookies.signIn, SIGNED_IN);
};

/**
 * The `Set-Cookie` values that sign the browser in and out.
 */
export interface SignInCookies {
  readonly signIn: string;
  readonly signOut: string;
}

/**
 * The `Set-Cookie` values that sign the browser in, and out by expiring the cookie: site-wide, unreadable by scripts,
 * sent on top-level navigations from other sites, and over HTTPS only when the server uses it.
 */
export const requireSignInCookies = (secure: boolean): Result.Result<SignInCookies, Cookies.CookiesError> => {
  const options: NonNullable<Cookies.Cookie['options']> = {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure,
  };

  return Result.all({
    signIn: Cookies.makeCookie(SIGN_IN_COOKIE, SIGNED_IN, options).pipe(Result.map(Cookies.serializeCookie)),
    signOut: Cookies.makeCookie(SIGN_IN_COOKIE, '', {
      ...options,
      maxAge: 0,
    }).pipe(Result.map(Cookies.serializeCookie)),
  });
};
