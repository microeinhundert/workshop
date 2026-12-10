import { assert, layer } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * Decodes a page of texts.
 */
const decodeTexts = Schema.decodeUnknownEffect(Schema.Array(Schema.String));

layer(GitHub.layerFrom(Function.constant(Effect.succeed('no'))))('The GitHub reads, of an answer of another shape', (it) => {
  it.effect('fail with GitHubFailed naming the path', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const failure = yield* Effect.flip(gitHub.read('repos/a/b', decodeTexts));

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'repos/a/b');
    });
  });
});
