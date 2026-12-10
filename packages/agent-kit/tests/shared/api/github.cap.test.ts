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

/**
 * How many items a full page holds.
 */
const FULL_PAGE = 100;

layer(
  GitHub.layerFrom(() => {
    return Effect.succeed({
      items: Array.makeBy(FULL_PAGE, Function.constant('x')),
      total: 0,
    });
  }),
)('The GitHub reads, of a list that never ends', (it) => {
  it.effect('fail with GitHubFailed at the page cap instead of reading on', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;

      const failure = yield* Effect.flip(
        gitHub.pages({
          decode: decodePage,
          itemsOf: (page) => {
            return page.items;
          },
          path: 'repos/a/b/pulls/1/files',
        }),
      );

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'does not end within the first 100 pages');
    });
  });
});
