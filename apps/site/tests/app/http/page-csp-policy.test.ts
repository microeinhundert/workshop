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
 * The sources of a page with no DevTools and the Flickr adapter off.
 */
const PLAIN = {
  devTools: Option.none<string>(),
  flickr: false,
};

/**
 * The sources of a page under the DevTools server.
 */
const WITH_DEVTOOLS = {
  ...PLAIN,
  devTools: Option.some('http://127.0.0.1:4774'),
};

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
    assert.strictEqual(pagePolicy('NONCE', PLAIN), POLICY);
  });

  it('lets the page reach the DevTools server over HTTP and WebSockets', () => {
    const policy = pagePolicy('NONCE', WITH_DEVTOOLS);

    assert.include(policy, "connect-src 'self' http://127.0.0.1:4774 ws://127.0.0.1:4774;");
  });

  it('allows same-origin and inline styles instead of the nonce while the DevTools run', () => {
    const policy = pagePolicy('NONCE', WITH_DEVTOOLS);

    assert.include(policy, "style-src 'self' 'unsafe-inline';");
  });

  it('allows images from the snapshot providers’ image hosts by exact host only', () => {
    const policy = pagePolicy('NONCE', PLAIN);

    assert.include(policy, "img-src 'self' https://thumb.wikimedia.org https://upload.wikimedia.org https://api.openverse.org;");
  });

  it('allows Flickr’s image host by exact host only while the Flickr adapter is on', () => {
    const policy = pagePolicy('NONCE', {
      ...PLAIN,
      flickr: true,
    });

    assert.include(policy, "img-src 'self' https://thumb.wikimedia.org https://upload.wikimedia.org https://api.openverse.org https://live.staticflickr.com;");
  });

  it('keeps Flickr’s image host out of the policy while the Flickr adapter is off', () => {
    assert.notInclude(pagePolicy('NONCE', PLAIN), 'staticflickr');
  });

  it('allows the data: images of the DevTools overlay while the DevTools run', () => {
    const policy = pagePolicy('NONCE', WITH_DEVTOOLS);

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
    const protectedResponse = withPagePolicy(response(contentType), 'NONCE', false);

    assert.deepStrictEqual(Option.fromNullishOr(protectedResponse.headers['content-security-policy']), expected);
  });

  it('leaves a 304, which reuses a cached document, as it is', () => {
    const notModified = withPagePolicy(response('text/html', 304), 'NONCE', false);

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
