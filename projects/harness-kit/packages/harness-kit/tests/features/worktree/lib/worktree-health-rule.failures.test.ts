import { assert, layer } from '@effect/vitest';
import { dyingFileSystem, forkUntilSleeping, hangingSpawnerAfter, signalledSpawner, startSignal, temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, FileSystem } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health-constructor.ts';
import type { WrittenWorktreeHealthOptions } from '#src/features/worktree/model/worktree-health-options.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string, options: WrittenWorktreeHealthOptions) => {
  return sessionStartContext(WORKTREE_HEALTH_CONSTRUCTOR, cwd, options);
};

/**
 * Runs the Policy at a session start in the given folder whose commands never exit, moves the clock past the deadline
 * once one of them runs, and returns the context the Policy adds.
 */
const stoppedAt = Effect.fnUntraced(function* (deadline: Duration.Duration, cwd: string, options: WrittenWorktreeHealthOptions) {
  const command = yield* startSignal('a command of the check');
  const hanging = startIn(cwd, options).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawnerAfter(command.give)));
  const session = yield* forkUntilSleeping(hanging, deadline);

  yield* command.started;
  yield* TestClock.adjust(deadline);

  return yield* Fiber.join(session);
});

layer(SESSION_STATE_LAYER)('WORKTREE_HEALTH_CONSTRUCTOR when the check cannot finish', (it) => {
  it.effect('says the check crashed when it dies', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      // A free-space limit no disk reaches, so the check goes on to read the folders of the worktrees.
      const context = yield* startIn(root, {
        lowDisk: '1 EiB',
      }).pipe(Effect.provideService(FileSystem.FileSystem, dyingFileSystem('readDirectory', 'the folder crashed')));

      assert.include(context, `Could not check the base commit, the free disk space and the install of ${root}`);
      assert.include(context, 'the check crashed');
      assert.include(context, 'the folder crashed');
    });
  });

  it.effect('stops a check whose command never exits at the deadline and says why', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const context = yield* stoppedAt(Duration.seconds(6), root, {});

      assert.include(context, `Could not check the base commit, the free disk space and the install of ${root}`);
      assert.include(context, 'the check took longer than 6s');
    });
  });

  it.effect('stops at the configured deadline', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const context = yield* stoppedAt(Duration.seconds(2), root, {
        deadlineMillis: 2000,
      });

      assert.include(context, 'the check took longer than 2s');
    });
  });

  it.effect('says which signal stopped a command of the check', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const context = yield* startIn(root, {}).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, signalledSpawner));

      assert.include(context, `Could not check the base commit, the free disk space and the install of ${root}`);
      assert.include(context, 'a command was stopped by SIGKILL');
    });
  });
});
