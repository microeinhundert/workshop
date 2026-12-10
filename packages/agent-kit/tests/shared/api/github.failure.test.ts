import { assert, layer } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * Decodes a page of texts.
 */
const decodeTexts = Schema.decodeUnknownEffect(Schema.Array(Schema.String));

layer(
  GitHub.layerFrom(() => {
    return GitHubFailed.make({
      message: 'down',
    });
  }),
)('The GitHub reads, of a failed read', (it) => {
  it.effect('pass the failure on as it is', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;

      const failure = yield* Effect.flip(
        gitHub.pages({
          decode: decodeTexts,
          itemsOf: Function.identity,
          path: 'repos/a/b',
        }),
      );

      assert.strictEqual(failure.message, 'down');
    });
  });
});
