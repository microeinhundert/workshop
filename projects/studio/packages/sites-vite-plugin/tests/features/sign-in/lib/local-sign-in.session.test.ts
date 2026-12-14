import { assert, describe, it } from '@effect/vitest';
import { Result } from 'effect';

import { localSignIn } from '#src/features/sign-in/lib/local-sign-in.ts';
import { requireSignInServer } from '#src/features/sign-in/lib/sign-in-server.ts';
import { signInPathTo } from '#src/features/sign-in/model/auth-routes.ts';
import { SIGN_IN_OUTCOME } from '#src/features/sign-in/model/sign-in-outcome.ts';
import { HTTP, NO_STORE } from '#tests/helpers/sign-in-servers.ts';
import { siteRequest } from '#tests/helpers/site-requests.ts';

/**
 * A development server on HTTPS.
 */
const HTTPS = Result.getOrThrow(requireSignInServer(true));

describe('Local sign-in', () => {
  it('signs the browser in and returns it to the requested path', () => {
    const outcome = localSignIn(siteRequest('/signin-with-chatgpt?return_to=/library%3Ffilter%3Dfavorites'), HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: {
          ...NO_STORE,
          location: '/library?filter=favorites',
          'set-cookie': '__sites_local_auth=1; Path=/; HttpOnly; SameSite=Lax',
        },
        status: 302,
      }),
    );
  });

  it('signs the browser in at the path it hands to callers, which returns to the page they name', () => {
    const outcome = localSignIn(siteRequest(signInPathTo('/library?filter=favorites')), HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: {
          ...NO_STORE,
          location: '/library?filter=favorites',
          'set-cookie': '__sites_local_auth=1; Path=/; HttpOnly; SameSite=Lax',
        },
        status: 302,
      }),
    );
  });

  it('signs the browser out after a form post with See Other', () => {
    const outcome = localSignIn(
      siteRequest('/signout-with-chatgpt', {
        method: 'POST',
      }),
      HTTPS,
    );

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: {
          ...NO_STORE,
          location: '/',
          'set-cookie': '__sites_local_auth=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax',
        },
        status: 303,
      }),
    );
  });

  it('leaves the sign-in callback to the Sites platform', () => {
    const outcome = localSignIn(siteRequest('/callback?code=abc'), HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: NO_STORE,
        status: 501,
      }),
    );
  });
});
