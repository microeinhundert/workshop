import { assert, describe, it } from '@effect/vitest';
import { Option, Result } from 'effect';
import { Headers } from 'effect/http';

import { localSignIn } from '#src/local-sign-in.ts';
import { SIGN_IN_OUTCOME } from '#src/sign-in-outcome.ts';
import { signInServer } from '#src/sign-in-server.ts';
import { siteRequest } from '#tests/helpers/site-requests.ts';

/**
 * Header edits that give a forwarded request the local account's identity.
 */
const LOCAL_IDENTITY_EDITS = [
  ['oai-authenticated-user-id', Option.some('local_seedy')],
  ['oai-authenticated-user-email', Option.some('seedy@sites.test')],
  ['oai-authenticated-user-full-name', Option.some('Seedy')],
  ['oai-authenticated-user-full-name-encoding', Option.some('percent-encoded-utf-8')],
] as const;

/**
 * A development server on plain HTTP.
 */
const HTTP = Result.getOrThrow(signInServer(false));

/**
 * A development server on HTTPS.
 */
const HTTPS = Result.getOrThrow(signInServer(true));

/**
 * A navigation from this machine to the sign-in path.
 */
const SIGN_IN = siteRequest('/signin-with-chatgpt');

/**
 * Headers of every answer the development server gives itself.
 */
const NO_STORE = {
  'cache-control': 'private, no-store',
};

describe('Local sign-in', () => {
  it('forwards a signed-out request from this machine unchanged', () => {
    const outcome = localSignIn(siteRequest('/gallery'), HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [],
      }),
    );
  });

  it('forwards a signed-in browser as the local account, without the sign-in cookie', () => {
    const request = siteRequest('/gallery', {
      headers: {
        cookie: 'theme=dark; __sites_local_auth=1',
      },
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['cookie', Option.some('theme=dark')], ...LOCAL_IDENTITY_EDITS],
      }),
    );
  });

  it('drops the Cookie header when the sign-in cookie was its only cookie', () => {
    const request = siteRequest('/gallery', {
      headers: {
        cookie: '__sites_local_auth=',
      },
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['cookie', Option.none()]],
      }),
    );
  });

  it('drops identity headers a client sends itself', () => {
    const request = siteRequest('/gallery', {
      headers: {
        'oai-authenticated-user-id': 'someone-else',
      },
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['oai-authenticated-user-id', Option.none()]],
      }),
    );
  });

  it('forwards a signed-in request from another machine without any identity', () => {
    const request = siteRequest('/gallery', {
      headers: {
        cookie: '__sites_local_auth=1',
        'oai-authenticated-user-id': 'someone-else',
      },
      remoteAddress: '192.168.1.20',
    });

    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Forward({
        edits: [['oai-authenticated-user-id', Option.none()]],
      }),
    );
  });

  it.each([
    {
      case: 'another machine',
      request: siteRequest('/signin-with-chatgpt', {
        remoteAddress: '192.168.1.20',
      }),
    },
    {
      case: 'a non-loopback host name',
      request: siteRequest('/signin-with-chatgpt', {
        headers: {
          host: 'studio.example',
        },
      }),
    },
    {
      case: 'an absolute URL of another origin',
      request: siteRequest('http://studio.example/signin-with-chatgpt'),
    },
    {
      case: 'a request without a Host header',
      request: {
        ...SIGN_IN,
        headers: Headers.remove(SIGN_IN.headers, 'host'),
      },
    },
  ])('refuses to sign in from $case', ({ request }) => {
    const outcome = localSignIn(request, HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: NO_STORE,
        status: 403,
      }),
    );
  });

  it('signs the browser in and returns it to the requested path', () => {
    const outcome = localSignIn(siteRequest('/signin-with-chatgpt?return_to=/gallery%3Fpage%3D2'), HTTP);

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: {
          ...NO_STORE,
          location: '/gallery?page=2',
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

  it.each([
    {
      case: 'a request from another origin',
      headers: {
        origin: 'https://studio.example',
      },
      method: 'GET',
      status: 403,
    },
    {
      case: 'a cross-site navigation',
      headers: {
        'sec-fetch-site': 'cross-site',
      },
      method: 'GET',
      status: 403,
    },
    {
      case: 'a prefetch',
      headers: {
        'sec-purpose': 'prefetch;prerender',
      },
      method: 'GET',
      status: 204,
    },
    {
      case: 'a router prefetch',
      headers: {
        'next-router-prefetch': '1',
      },
      method: 'GET',
      status: 204,
    },
  ] as const)('answers $case to the sign-in path without signing in', ({ headers, method, status }) => {
    const outcome = localSignIn(
      siteRequest('/signin-with-chatgpt', {
        headers,
        method,
      }),
      HTTP,
    );

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: NO_STORE,
        status,
      }),
    );
  });

  it('rejects a form post to the sign-in path with the methods it allows', () => {
    const outcome = localSignIn(
      siteRequest('/signin-with-chatgpt', {
        method: 'POST',
      }),
      HTTP,
    );

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: {
          ...NO_STORE,
          allow: 'GET',
        },
        status: 405,
      }),
    );
  });

  it('rejects a request to a sign-in path whose method is no known HTTP method', () => {
    const outcome = localSignIn(
      {
        ...siteRequest('/signout-with-chatgpt'),
        method: Option.none(),
      },
      HTTP,
    );

    assert.deepStrictEqual(
      outcome,
      SIGN_IN_OUTCOME.Respond({
        headers: {
          ...NO_STORE,
          allow: 'GET, POST',
        },
        status: 405,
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
