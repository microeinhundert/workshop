import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { HttpServerResponse } from 'effect/http';

import { newNonce, pagePolicy, withPagePolicy } from '#src/app/http/page-csp-policy.ts';

/**
 * The page policy of the nonce `NONCE`, as it is sent.
 */
const POLICY =
  "base-uri 'none'; connect-src 'self'; default-src 'none'; form-action 'self'; frame-ancestors 'self'; img-src 'self' https://thumb.wikimedia.org https://upload.wikimedia.org https://api.openverse.org; script-src 'nonce-NONCE' 'self'; style-src 'nonce-NONCE'; style-src-attr 'unsafe-inline'";

/**
 * A response of the given content type and status.
 */
const response = (contentType: string, status = 200) => {
  return HttpServerResponse.text('body', {
    contentType,
    status,
  });
};

describe('Page content security policy', () => {
  it('names the nonce in the script and style sources only', () => {
    assert.strictEqual(pagePolicy('NONCE', Option.none()), POLICY);
  });

  it('lets the page reach the DevTools server over HTTP and WebSockets', () => {
    const policy = pagePolicy('NONCE', Option.some('http://127.0.0.1:4774'));

    assert.include(policy, "connect-src 'self' http://127.0.0.1:4774 ws://127.0.0.1:4774;");
  });

  it('allows same-origin and inline styles instead of the nonce while the DevTools run', () => {
    const policy = pagePolicy('NONCE', Option.some('http://127.0.0.1:4774'));

    assert.include(policy, "style-src 'self' 'unsafe-inline';");
  });

  it('allows images from the snapshot providers’ image hosts by exact host only', () => {
    const policy = pagePolicy('NONCE', Option.none());

    assert.include(policy, "img-src 'self' https://thumb.wikimedia.org https://upload.wikimedia.org https://api.openverse.org;");
  });

  it('allows the data: images of the DevTools overlay while the DevTools run', () => {
    const policy = pagePolicy('NONCE', Option.some('http://127.0.0.1:4774'));

    assert.include(policy, "img-src 'self' https://thumb.wikimedia.org https://upload.wikimedia.org https://api.openverse.org data:;");
  });

  it.each([
    {
      contentType: 'text/html; charset=UTF-8',
      expected: Option.some(POLICY),
    },
    {
      contentType: 'TEXT/HTML',
      expected: Option.some(POLICY),
    },
    {
      contentType: 'application/json',
      expected: Option.none(),
    },
    {
      contentType: 'text/plain',
      expected: Option.none(),
    },
  ])('protects only HTML documents: $contentType', ({ contentType, expected }) => {
    const protectedResponse = withPagePolicy(response(contentType), 'NONCE');

    assert.deepStrictEqual(Option.fromNullishOr(protectedResponse.headers['content-security-policy']), expected);
  });

  it('leaves a 304, which reuses a cached document, as it is', () => {
    const notModified = withPagePolicy(response('text/html', 304), 'NONCE');

    assert.isUndefined(notModified.headers['content-security-policy']);
  });

  it.effect('makes a fresh Base64 nonce of random bytes', () => {
    return Effect.gen(function* () {
      const first = yield* newNonce;
      const second = yield* newNonce;

      assert.match(first, /^[\w+/]{22}==$/u);
      assert.notStrictEqual(first, second);
    }).pipe(Effect.provideService(SecureRandom.SecureRandom, SecureRandom.make(SecureRandom.randomBytesUnsafe)));
  });
});
