import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Schema } from 'effect';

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

layer(
  GitHub.layerFrom(() => {
    return Effect.succeed({
      items: Array.makeBy(30, Function.constant('x')),
      total: 40,
    });
  }),
)('The GitHub reads, of a list that states more items than it gave', (it) => {
  it.effect('fail with GitHubFailed, since a short page that is not the last would hide the items after it', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;

      const failure = yield* Effect.flip(
        gitHub.pages({
          decode: decodePage,
          itemsOf: (page) => {
            return page.items;
          },
          path: 'repos/a/b/commits/abc/check-runs',
          totalOf: (page) => {
            return page.total;
          },
        }),
      );

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, '30 items, fewer than the 40');
    });
  });
});
