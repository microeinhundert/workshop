import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Option } from 'effect';

import { isSignedIn, requestCookies, signInCookie } from '#src/sign-in-cookie.ts';

describe('Sign-in cookie', () => {
  it('separates the sign-in cookie from the application cookies, which keep their pairs verbatim', () => {
    const cookies = requestCookies(Option.some(' theme=dark ;__sites_local_auth=1; session=a%20b;;'));

    assert.deepStrictEqual(cookies, { application: ['theme=dark', 'session=a%20b'], signIn: ['1'] });
  });

  it('reads no cookies from a request without a Cookie header', () => {
    assert.deepStrictEqual(requestCookies(Option.none()), { application: [], signIn: [] });
  });

  it.each([
    { header: '__sites_local_auth=1', signedIn: true },
    { header: '__sites_local_auth=', signedIn: false },
    { header: '__sites_local_auth=1; __sites_local_auth=1', signedIn: false },
    { header: 'theme=dark', signedIn: false },
  ])('treats $header as signed in: $signedIn', ({ header, signedIn }) => {
    assert.strictEqual(Option.some(header).pipe(requestCookies, isSignedIn), signedIn);
  });

  it('signs in with a site-wide, script-hidden, same-site cookie', () => {
    assertSuccess(signInCookie(true, false), '__sites_local_auth=1; Path=/; HttpOnly; SameSite=Lax');
  });

  it('signs out by expiring the cookie', () => {
    assertSuccess(signInCookie(false, false), '__sites_local_auth=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax');
  });

  it('sends the cookie over HTTPS only when the server uses HTTPS', () => {
    assertSuccess(signInCookie(true, true), '__sites_local_auth=1; Path=/; HttpOnly; Secure; SameSite=Lax');
  });
});
