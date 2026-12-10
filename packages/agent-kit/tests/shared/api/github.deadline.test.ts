import { assert, layer } from '@effect/vitest';
import { hangingSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { Duration, Effect, Fiber, Layer, Schema } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * Decodes anything `gh` could print.
 */
const decodeAnything = Schema.decodeUnknownEffect(Schema.Json);

layer(GitHub.layerNoDeps.pipe(Layer.provide(Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner))))('The GitHub reads, where gh never ends', (it) => {
  it.effect('fail with GitHubFailed once the deadline of a call has passed', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const deadline = Duration.seconds(60);
      const fiber = yield* forkUntilSleeping(Effect.flip(gitHub.read('repos/a/b', decodeAnything)), deadline);

      yield* TestClock.adjust(deadline);

      const failure = yield* Fiber.join(fiber);

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'did not finish');
      assert.include(failure.message, 'had not ended after');
    });
  });
});
