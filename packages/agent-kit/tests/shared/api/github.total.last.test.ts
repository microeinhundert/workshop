import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Schema, String } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * Decodes a page of a list: its items and the total the list states.
 */
const decodePage = Schema.decodeUnknownEffect(
  Schema.Struct({
    items: Schema.Array(Schema.String),
    total: Schema.Int,
  }),
);

/**
 * The answer to a page: a full first page and a short second one, each stating the total the case gives it.
 */
const page = (path: string) => {
  if (String.endsWith(path, 'page=1')) {
    return Effect.succeed({
      items: Array.makeBy(100, Function.constant('x')),
      total: 102,
    });
  }

  return Effect.succeed({
    items: Array.makeBy(2, Function.constant('x')),
    total: 150,
  });
};

layer(GitHub.layerFrom(page))('The GitHub reads, of a short second page whose total is larger than what was read', (it) => {
  it.effect('fail where the last page states more than the pages gave (a check that stops after the first page misses it)', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;

      const failure = yield* Effect.flip(
        gitHub.pages({
          decode: decodePage,
          itemsOf: (listed) => {
            return listed.items;
          },
          path: 'repos/a/b/commits/abc/check-runs',
          totalOf: (listed) => {
            return listed.total;
          },
        }),
      );

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, '102 items, fewer than the 150');
    });
  });
});
