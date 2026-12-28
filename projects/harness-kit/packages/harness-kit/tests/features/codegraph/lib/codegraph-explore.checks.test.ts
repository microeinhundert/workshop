import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, hangingSpawnerAfter, startSignal, writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, FileSystem, Option, pipe, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { INDEX_FILE } from '#src/features/codegraph/model/codegraph-build.ts';
import { explore, exploreBriefly, indexedWorktree, mainCheckout } from '#tests/helpers/codegraph-explore.ts';
import { codeGraphStarted, hangingCodeGraphRoot, signalledCodeGraphRoot, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('codegraph_explore checks that cannot finish', (it) => {
  it.effect('lets the call through, with how to sync by hand, when the sync outlasts the deadline', () => {
    return Effect.gen(function* () {
      const main = yield* mainCheckout;
      const worktree = yield* hangingCodeGraphRoot;
      yield* writeFiles(worktree, {
        '.git/HEAD': 'ref: refs/heads/agent\n',
      });

      const call = yield* forkUntilSleeping(exploreBriefly(main, worktree, Option.some(worktree)), Duration.millis(300));

      yield* codeGraphStarted(worktree);
      yield* TestClock.adjust(Duration.millis(300));
      const answer = yield* Fiber.join(call);

      assert.include(answer, `Context: CodeGraph could not sync its index of ${worktree} (the check took longer than 300ms).`);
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
      const command = yield* startSignal('a command of the check');

      const call = yield* forkUntilSleeping(exploreBriefly(main, worktree, Option.some(worktree)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawnerAfter(command.give))), Duration.millis(300));

      yield* command.started;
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
});
