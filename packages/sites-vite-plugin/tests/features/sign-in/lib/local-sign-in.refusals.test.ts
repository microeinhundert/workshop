import { assert, describe, it } from '@effect/vitest';
import { Option, Tuple } from 'effect';
import { Headers } from 'effect/http';

import { localSignIn } from '#src/features/sign-in/lib/local-sign-in.ts';
import { SIGN_IN_OUTCOME } from '#src/features/sign-in/model/sign-in-outcome.ts';
import { HTTP, NO_STORE } from '#tests/helpers/sign-in-servers.ts';
import { siteRequest } from '#tests/helpers/site-requests.ts';

/**
 * A navigation from this machine to the sign-in path.
 */
const SIGN_IN = siteRequest('/signin-with-chatgpt');

describe('Local sign-in', () => {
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

  it.each(
    Tuple.make(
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
    ),
  )('answers $case to the sign-in path without signing in', ({ headers, method, status }) => {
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
});
