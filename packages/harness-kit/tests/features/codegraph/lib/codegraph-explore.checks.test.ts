import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping } from '@studio/test-kit/shared/lib/sleeping-fiber.ts';
import { writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, FileSystem, Function, Option, Path, pipe, Schedule, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { INDEX_FILE } from '#src/features/codegraph/model/codegraph-build.ts';
import { explore, exploreBriefly, indexedWorktree, mainCheckout } from '#tests/helpers/codegraph-explore.ts';
import { hangingCodeGraphRoot, RECORDED_ARGUMENTS, recordedArguments, signalledCodeGraphRoot, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { hangingSpawner } from '#tests/helpers/scripted-spawner.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Waits until the file exists: looks every 10 milliseconds, for at most 10 seconds.
 */
const awaitFile = (file: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.exists(file);
  }).pipe(
    Effect.filterOrFail(Function.identity),
    Effect.retry(
      Schedule.spaced(Duration.millis(10)).pipe(
        Schedule.upTo({
          duration: Duration.seconds(10),
        }),
      ),
    ),
  );
};

layer(SESSION_STATE_LAYER)('codegraph_explore checks that cannot finish, and the sync lock', (it) => {
  it.effect('lets the call through, with how to sync by hand, when the sync outlasts the deadline', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* hangingCodeGraphRoot;
      yield* writeFiles(worktree, {
        '.git/HEAD': 'ref: refs/heads/agent\n',
      });

      const lock = path.join(worktree, '.git', 'harness-kit', 'codegraph-sync.lock');

      const call = yield* forkUntilSleeping(exploreBriefly(main, worktree, Option.some(worktree)), Duration.millis(300));
      // Live clock: the call takes the lock through the real file system, on real time, before its sync hangs.
      yield* TestClock.withLive(awaitFile(lock));
      yield* TestClock.adjust(Duration.millis(300));
      const answer = yield* Fiber.join(call);
      const left = yield* fileSystem.readDirectory(path.dirname(lock));

      assert.include(answer, `Context: CodeGraph could not sync its index of ${worktree} (the check took longer than 300ms).`);
      assert.deepStrictEqual(left, []);
    });
  });

  it.effect('lets the call through, with how to sync by hand, when a signal ends the sync', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* signalledCodeGraphRoot;

      const answer = yield* explore(main, worktree, Option.some(worktree));

      assert.include(answer, `Context: CodeGraph could not sync its index of ${worktree} (a command was stopped by SIGKILL before it finished: Indexing).`);
    });
  });

  it.effect('refuses the call, rather than let it read another checkout’s index, when the check of a worktree without an index outlasts the deadline', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* unindexedCheckout(0);

      const call = yield* forkUntilSleeping(exploreBriefly(main, worktree, Option.some(worktree)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner)), Duration.millis(300));

      yield* TestClock.adjust(Duration.millis(300));
      const answer = yield* Fiber.join(call);

      assert.include(answer, `Deny: CodeGraph could not check its index of ${worktree} (the check took longer than 300ms) and cannot tell that it has one`);
      assert.include(answer, `Fix: Run \`codegraph init --yes\` in ${worktree}`);
    });
  });

  it.effect('refuses the call when the check of the index dies, rather than let it read another checkout’s index', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();

      const dying = FileSystem.make({
        ...fileSystem,
        access: (file, options) => {
          if (pipe(file, String.endsWith(INDEX_FILE))) {
            return Effect.die('the disk went away');
          }

          return fileSystem.access(file, options);
        },
      });

      const answer = yield* explore(main, worktree, Option.some(worktree)).pipe(Effect.provideService(FileSystem.FileSystem, dying));

      assert.include(answer, `Deny: CodeGraph could not check its index of ${worktree} (the check crashed: "the disk went away") and cannot tell that it has one`);
    });
  });

  it.effect('skips the sync while another call’s sync of the same worktree holds the lock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();
      yield* writeFiles(worktree, {
        '.git/harness-kit/codegraph-sync.lock': '',
      });

      const answer = yield* explore(main, worktree, Option.some(worktree));
      const synced = yield* fileSystem.exists(path.join(worktree, RECORDED_ARGUMENTS));

      assert.strictEqual(answer, `Context: Another call is syncing CodeGraph's index of ${worktree}, so codegraph_explore may answer from an index a few seconds behind the working tree.`);
      assert.isFalse(synced);
    });
  });

  it.effect('takes over the lock of a sync that stopped long ago, syncs, and leaves no lock behind', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* mainCheckout;
      const worktree = yield* indexedWorktree();
      const lock = path.join(worktree, '.git', 'harness-kit', 'codegraph-sync.lock');
      yield* writeFiles(worktree, {
        '.git/harness-kit/codegraph-sync.lock': '',
      });
      yield* fileSystem.utimes(lock, 0, 0);
      yield* TestClock.adjust(Duration.minutes(2));

      const answer = yield* explore(main, worktree, Option.some(worktree));
      const recorded = yield* recordedArguments(worktree);
      const locked = yield* fileSystem.exists(lock);

      assert.strictEqual(answer, 'Allow');
      assert.strictEqual(recorded, `sync ${worktree}`);
      assert.isFalse(locked);
    });
  });
});
