import { assert, describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Effect, Option, pipe, Predicate, String } from 'effect';

import { html, responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * Nonce a CSP directive authorizes; a missing policy authorizes none.
 */
const nonceOf = (policy: null | string, directive: string): Option.Option<string> => {
  if (Predicate.isNull(policy)) {
    return Option.none();
  }

  return pipe(
    policy,
    String.match(new RegExp(`${directive}[^;]*'nonce-([^']+)'`, 'u')),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
};

/**
 * Nonce of the first script a page renders.
 */
const scriptNonce = (page: string) => {
  return pipe(
    page,
    String.match(/<script nonce="([^"]+)"/u),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
};

describe('Private page response security', () => {
  it.effect('requires authentication at the Studio root', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/', {
        user: null,
      });

      assert.strictEqual(response.status, 401);
    });
  });

  it.effect('authorizes exactly the script nonce rendered into the library', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library');

      const page = yield* responseText(response);
      const nonce = scriptNonce(page);
      const hasNonce = Option.isSome(nonce);
      assertTrue(hasNonce);
      assert.include(response.headers.get('content-security-policy'), `script-src 'nonce-${nonce.value}'`);
    });
  });

  it.effect('serves the library as a private HTML page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library');

      assert.strictEqual(response.headers.get('cache-control'), 'private, no-store');
    });
  });

  it.effect('requires sign-in for the library page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library', {
        user: null,
      });

      assert.strictEqual(response.status, 401);
    });
  });

  it.effect('sends a signed-out person opening a page through the ChatGPT sign-in, back to the page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library?favorites=true', {
        headers: {
          'sec-fetch-mode': 'navigate',
        },
        user: null,
      });

      assert.deepStrictEqual([response.status, response.headers.get('location'), response.headers.get('cache-control')], [303, '/signin-with-chatgpt?return_to=%2Flibrary%3Ffavorites%3Dtrue', 'private, no-store']);
    });
  });

  it.effect('sends a signed-out person opening a download through the ChatGPT sign-in, back to the download', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/download/draft/job', {
        headers: {
          'sec-fetch-mode': 'navigate',
        },
        user: null,
      });

      assert.deepStrictEqual([response.status, response.headers.get('location')], [303, '/signin-with-chatgpt?return_to=%2Fdownload%2Fdraft%2Fjob']);
    });
  });

  it.effect('shares its CSP nonce between scripts and styles for frame navigation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library');

      const policy = response.headers.get('content-security-policy');
      const script = nonceOf(policy, 'script-src');
      script.pipe(Option.isSome, assertTrue);
      assert.deepStrictEqual(nonceOf(policy, 'style-src'), script);
    });
  });

  it.effect('allows Flickr’s image host in the page policy only while the Flickr adapter is on', () => {
    return Effect.gen(function* () {
      const off = yield* studio();

      const unconfirmed = yield* studio({
        bindings: {
          FLICKR_API_KEY: 'a-flickr-key',
        },
      });

      const on = yield* studio({
        bindings: {
          FLICKR_API_KEY: 'a-flickr-key',
          FLICKR_KEY_USE_CONFIRMED: 'true',
        },
      });

      const policies = yield* Effect.forEach(
        [off, unconfirmed, on],
        (fixture) => {
          return fixture.get('/library').pipe(
            Effect.map((response) => {
              return pipe(response.headers.get('content-security-policy') ?? '', String.includes('https://live.staticflickr.com'));
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(policies, [false, false, true]);
    });
  });

  it.effect('does not serialize a saved connection key into page HTML', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;

      const page = yield* html(fixture, '/connect');

      assert.notInclude(page, TEST_KEY);
    });
  });
});
