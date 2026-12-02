import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Request routing', () => {
  it.effect('opens the library at the Studio root', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/');

      const page = yield* responseText(response);
      assert.match(page, /<title[^>]*>Library · FLUX Person Compose Studio<\/title>/u);
    });
  });

  it.effect('opens the Snapshot Finder’s pages at their own addresses', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const titles = yield* Effect.forEach(
        ['/snapshots', '/snapshots/favorites', '/snapshots/collections', '/snapshots/collections/summer'],
        (path) => {
          return Effect.flatMap(fixture.get(path), responseText).pipe(
            Effect.map((page) => {
              return /<title[^>]*>(?<title>[^<]*)<\/title>/u.exec(page)?.groups?.title;
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(titles, ['Snapshots · FLUX Person Compose Studio', 'Favorite snapshots · FLUX Person Compose Studio', 'Snapshot collections · FLUX Person Compose Studio', 'Snapshot collection · FLUX Person Compose Studio']);
    });
  });

  it.effect('answers an unknown path with a plain-text 404', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/unknown/path');

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, text], [404, 'Not found']);
    });
  });

  it.effect('rejects a malformed forwarded user id as invalid input', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library', {
        user: '../alice',
      });

      assert.strictEqual(response.status, 400);
    });
  });
});
