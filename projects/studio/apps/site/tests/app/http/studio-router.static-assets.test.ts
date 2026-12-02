import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, pipe, String } from 'effect';

import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The deployed version the library page's script link names.
 */
const deployedVersion = Effect.fnUntraced(function* () {
  const fixture = yield* studio();
  const response = yield* fixture.get('/library');
  const page = yield* responseText(response);

  const version = pipe(
    page,
    String.match(/hydrate\.js\?v=(?<version>[^"]+)"/u),
    Option.flatMapNullishOr((match) => {
      return match.groups?.version;
    }),
  );

  return {
    fixture,
    version: yield* Effect.fromOption(version),
  };
});

describe('Static browser assets', () => {
  it.effect('serves the script unversioned as uncached JavaScript with its length', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* deployedVersion();

      const response = yield* fixture.get('/assets/hydrate.js');

      const script = yield* responseText(response);
      assert.deepStrictEqual(
        [response.status, response.headers.get('content-type'), response.headers.get('cache-control'), response.headers.get('x-content-type-options'), response.headers.get('content-length')],
        [200, 'text/javascript; charset=utf-8', 'no-store', 'nosniff', `${new TextEncoder().encode(script).byteLength}`],
      );
    });
  });

  it.effect('serves the script of the deployed version as immutable', () => {
    return Effect.gen(function* () {
      const { fixture, version } = yield* deployedVersion();

      const response = yield* fixture.get(`/assets/hydrate.js?v=${version}`);

      assert.deepStrictEqual([response.status, response.headers.get('cache-control')], [200, 'public, max-age=31536000, immutable']);
    });
  });

  it.effect.each([
    {
      path: '/assets/hydrate.js?v=stale',
      reason: 'a version other than the deployed one',
    },
    {
      path: '/assets/nope.js',
      reason: 'a file that does not exist',
    },
  ])('answers $reason with the uncached plain-text 404', ({ path }) => {
    return Effect.gen(function* () {
      const { fixture } = yield* deployedVersion();

      const response = yield* fixture.get(path);

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, text, response.headers.get('cache-control')], [404, 'Not found', 'no-store']);
    });
  });

  it.effect('treats an empty version like none', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* deployedVersion();

      const response = yield* fixture.get('/assets/hydrate.js?v=');

      assert.deepStrictEqual([response.status, response.headers.get('cache-control')], [200, 'no-store']);
    });
  });

  it.effect('answers HEAD with the headers of the script and no body', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* deployedVersion();
      const full = yield* fixture.get('/assets/hydrate.js');

      const response = yield* fixture.request('/assets/hydrate.js', {
        method: 'HEAD',
      });

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, response.headers.get('content-length'), text], [200, full.headers.get('content-length'), '']);
    });
  });

  it.effect('serves no validators, since a built file never changes under its name', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* deployedVersion();

      const response = yield* fixture.get('/assets/hydrate.js');

      assert.deepStrictEqual([response.headers.get('etag'), response.headers.get('last-modified'), response.headers.get('accept-ranges')], [null, null, null]);
    });
  });
});
