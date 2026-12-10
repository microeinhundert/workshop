import { assert, layer } from '@effect/vitest';
import { unspawnableSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Effect, Layer, Schema } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * Decodes anything `gh` could print.
 */
const decodeAnything = Schema.decodeUnknownEffect(Schema.Json);

layer(GitHub.layerNoDeps.pipe(Layer.provide(Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner))))('The GitHub reads, where gh is missing', (it) => {
  it.effect('fail with GitHubFailed instead of crashing', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const failure = yield* Effect.flip(gitHub.read('repos/a/b', decodeAnything));

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'did not finish');
    });
  });
});
