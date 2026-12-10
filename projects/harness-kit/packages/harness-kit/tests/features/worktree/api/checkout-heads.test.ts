import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { unspawnableSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Layer, Option, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { checkoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';

/**
 * Runs the effect with a spawner that cannot start a git that asks `merge-base`; every other command runs for real.
 */
const withoutMergeBase = Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (spawner) => {
  return ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command) && Array.contains(command.args, 'merge-base')) {
      return unspawnableSpawner.spawn(command);
    }

    return spawner.spawn(command);
  });
});

// A test console per case, so each reads only what its own run logged.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})('checkoutBase', (it) => {
  it.effect('reads none where git cannot be run, so the worktree check only adds no warning, and blocks nothing', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const base = yield* checkoutBase(root).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner));

      assert.deepStrictEqual(base, Option.none());
    });
  });

  it.effect('logs git_read_failed with the reason of a git that cannot be run, and no message', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      yield* checkoutBase(root).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner));
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, [
        {
          annotations: {
            reason: 'ProcessNotStarted',
          },
          message: 'git_read_failed',
        },
        {
          annotations: {
            reason: 'ProcessNotStarted',
          },
          message: 'git_read_failed',
        },
      ]);
    });
  });

  it.effect(
    'reports a worktree behind the main checkout, and none rather than behind where git cannot tell how the two relate',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const { root } = yield* clonedRepository();
        const worktree = path.join(path.dirname(root), 'linked');

        yield* git(root, ['worktree', 'add', '--quiet', '-b', 'linked', worktree]);
        yield* commitAll(root, 'second', '2026-01-02T10:00:00Z');

        const behind = yield* checkoutBase(worktree);
        const unknown = yield* checkoutBase(worktree).pipe(withoutMergeBase);

        assert.deepStrictEqual(
          Option.map(behind, ({ current, worktree: linked }) => {
            return [current, linked];
          }),
          Option.some([false, true]),
        );
        assert.deepStrictEqual(unknown, Option.none());
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
