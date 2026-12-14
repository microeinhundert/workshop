import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Option } from 'effect';

import { isSignedIn, LOCAL_SIGN_IN_COOKIE, requestCookies, requireSignInCookies } from '#src/features/sign-in/lib/sign-in-cookie.ts';

describe('Sign-in cookie', () => {
  it('separates the sign-in cookie from the application cookies, which keep their pairs verbatim', () => {
    const cookies = requestCookies(Option.some(' theme=dark ;__sites_local_auth=1; session=a%20b;;'));

    assert.deepStrictEqual(cookies, {
      application: ['theme=dark', 'session=a%20b'],
      signIn: ['1'],
    });
  });

  it('reads no cookies from a request without a Cookie header', () => {
    assert.deepStrictEqual(requestCookies(Option.none()), {
      application: [],
      signIn: [],
    });
  });

  it.each([
    {
      header: '__sites_local_auth=1',
      signedIn: true,
    },
    {
      header: '__sites_local_auth=',
      signedIn: false,
    },
    {
      header: '__sites_local_auth=1; __sites_local_auth=1',
      signedIn: false,
    },
    {
      header: 'theme=dark',
      signedIn: false,
    },
  ])('treats $header as signed in: $signedIn', ({ header, signedIn }) => {
    assert.strictEqual(Option.some(header).pipe(requestCookies, isSignedIn), signedIn);
  });

  it('treats a request that carries the cookie it hands to callers as signed in', () => {
    const header = `theme=dark; ${LOCAL_SIGN_IN_COOKIE.name}=${LOCAL_SIGN_IN_COOKIE.value}`;

    assert.isTrue(Option.some(header).pipe(requestCookies, isSignedIn));
  });

  it('signs in with a site-wide, script-hidden, same-site cookie and out by expiring it', () => {
    assertSuccess(requireSignInCookies(false), {
      signIn: '__sites_local_auth=1; Path=/; HttpOnly; SameSite=Lax',
      signOut: '__sites_local_auth=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax',
    });
  });

  it('sends the cookie over HTTPS only when the server uses HTTPS', () => {
    assertSuccess(requireSignInCookies(true), {
      signIn: '__sites_local_auth=1; Path=/; HttpOnly; Secure; SameSite=Lax',
      signOut: '__sites_local_auth=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax',
    });
  });
});
