import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { Headers } from 'effect/http';

import { localSignIn } from '#src/local-sign-in.ts';
import { SIGN_IN_OUTCOME } from '#src/sign-in-outcome.ts';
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
 * A navigation from this machine to the sign-in path.
 */
const SIGN_IN = siteRequest('/signin-with-chatgpt');

/**
 * Headers of every answer the development server gives itself.
 */
const NO_STORE = { 'cache-control': 'private, no-store' };

describe('Local sign-in', () => {
  it.effect('forwards a signed-out request from this machine unchanged', () => {
    return Effect.gen(function* () {
      const outcome = yield* localSignIn(siteRequest('/gallery'), false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Forward({ edits: [] }));
    });
  });

  it.effect('forwards a signed-in browser as the local account, without the sign-in cookie', () => {
    return Effect.gen(function* () {
      const request = siteRequest('/gallery', { headers: { cookie: 'theme=dark; __sites_local_auth=1' } });

      const outcome = yield* localSignIn(request, false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Forward({ edits: [['cookie', Option.some('theme=dark')], ...LOCAL_IDENTITY_EDITS] }));
    });
  });

  it.effect('drops the Cookie header when the sign-in cookie was its only cookie', () => {
    return Effect.gen(function* () {
      const request = siteRequest('/gallery', { headers: { cookie: '__sites_local_auth=' } });

      const outcome = yield* localSignIn(request, false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Forward({ edits: [['cookie', Option.none()]] }));
    });
  });

  it.effect('drops identity headers a client sends itself', () => {
    return Effect.gen(function* () {
      const request = siteRequest('/gallery', { headers: { 'oai-authenticated-user-id': 'someone-else' } });

      const outcome = yield* localSignIn(request, false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Forward({ edits: [['oai-authenticated-user-id', Option.none()]] }));
    });
  });

  it.effect('forwards a signed-in request from another machine without any identity', () => {
    return Effect.gen(function* () {
      const request = siteRequest('/gallery', { headers: { cookie: '__sites_local_auth=1', 'oai-authenticated-user-id': 'someone-else' }, remoteAddress: '192.168.1.20' });

      const outcome = yield* localSignIn(request, false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Forward({ edits: [['oai-authenticated-user-id', Option.none()]] }));
    });
  });

  it.effect.each([
    { case: 'another machine', request: siteRequest('/signin-with-chatgpt', { remoteAddress: '192.168.1.20' }) },
    { case: 'a non-loopback host name', request: siteRequest('/signin-with-chatgpt', { headers: { host: 'studio.example' } }) },
    { case: 'an absolute URL of another origin', request: siteRequest('http://studio.example/signin-with-chatgpt') },
    { case: 'a request without a Host header', request: { ...SIGN_IN, headers: Headers.remove(SIGN_IN.headers, 'host') } },
  ])('refuses to sign in from $case', ({ request }) => {
    return Effect.gen(function* () {
      const outcome = yield* localSignIn(request, false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Respond({ headers: NO_STORE, status: 403 }));
    });
  });

  it.effect('signs the browser in and returns it to the requested path', () => {
    return Effect.gen(function* () {
      const outcome = yield* localSignIn(siteRequest('/signin-with-chatgpt?return_to=/gallery%3Fpage%3D2'), false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Respond({ headers: { ...NO_STORE, location: '/gallery?page=2', 'set-cookie': '__sites_local_auth=1; Path=/; HttpOnly; SameSite=Lax' }, status: 302 }));
    });
  });

  it.effect('signs the browser out after a form post with See Other', () => {
    return Effect.gen(function* () {
      const outcome = yield* localSignIn(siteRequest('/signout-with-chatgpt', { method: 'POST' }), true);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Respond({ headers: { ...NO_STORE, location: '/', 'set-cookie': '__sites_local_auth=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax' }, status: 303 }));
    });
  });

  it.effect.each([
    { case: 'a request from another origin', headers: { origin: 'https://studio.example' }, method: 'GET', status: 403 },
    { case: 'a cross-site navigation', headers: { 'sec-fetch-site': 'cross-site' }, method: 'GET', status: 403 },
    { case: 'a prefetch', headers: { 'sec-purpose': 'prefetch;prerender' }, method: 'GET', status: 204 },
    { case: 'a router prefetch', headers: { 'next-router-prefetch': '1' }, method: 'GET', status: 204 },
  ])('answers $case to the sign-in path without signing in', ({ headers, method, status }) => {
    return Effect.gen(function* () {
      const outcome = yield* localSignIn(siteRequest('/signin-with-chatgpt', { headers, method }), false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Respond({ headers: NO_STORE, status }));
    });
  });

  it.effect('rejects a form post to the sign-in path with the methods it allows', () => {
    return Effect.gen(function* () {
      const outcome = yield* localSignIn(siteRequest('/signin-with-chatgpt', { method: 'POST' }), false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Respond({ headers: { ...NO_STORE, allow: 'GET' }, status: 405 }));
    });
  });

  it.effect('leaves the sign-in callback to the Sites platform', () => {
    return Effect.gen(function* () {
      const outcome = yield* localSignIn(siteRequest('/callback?code=abc'), false);

      assert.deepStrictEqual(outcome, SIGN_IN_OUTCOME.Respond({ headers: NO_STORE, status: 501 }));
    });
  });
});
