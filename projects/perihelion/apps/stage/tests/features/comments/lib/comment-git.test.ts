import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { hangingSpawner, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Effect, Fiber } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { GIT_DEADLINE, repositoryFolder } from '#src/features/comments/lib/comment-git.ts';

layer(NodeServices.layer)('Questions of the comments to git', (it) => {
  it.effect('says of a git that cannot be started that it cannot, and asks for no other checkout', () => {
    return Effect.gen(function* () {
      const refused = yield* repositoryFolder('/stage').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      assert.match(refused.message, /^comments: Could not run git rev-parse --show-cdup in \/stage: /u);
      assert.notInclude(refused.message, 'checkout');
    });
  });

  it.effect('says of a git that ran past its deadline that it did, and asks for no other checkout', () => {
    return Effect.gen(function* () {
      const asked = yield* repositoryFolder('/stage').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner), Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(GIT_DEADLINE);

      const refused = yield* Fiber.join(asked);

      assert.strictEqual(refused.message, 'comments: git rev-parse --show-cdup in /stage had not finished after 30s and was stopped');
    });
  });
});
