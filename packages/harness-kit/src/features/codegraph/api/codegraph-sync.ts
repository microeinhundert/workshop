import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, FileSystem, Option, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { claimFile, idleSince } from '#src/features/codegraph/api/codegraph-build.ts';
import { CodeGraphSyncFailed } from '#src/features/codegraph/model/codegraph-failures.ts';
import { COMMAND_SHUTDOWN_GRACE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * Fails with what a sync printed when it exited with an error.
 */
const checkSynced = (exitCode: ChildProcessSpawner.ExitCode, output: string) => {
  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Effect.fail(
      CodeGraphSyncFailed.make({
        message: `codegraph sync exited with code ${exitCode}: ${output}`,
      }),
    );
  }

  return Effect.void;
};

/**
 * Brings the CodeGraph index of the repository at `root` up to date with its working tree with the `codegraph` command
 * at `bin`, running `codegraph sync` to its end, which absorbs every edit made while no CodeGraph MCP server watched it.
 * A sync that exits with an error fails with `CodeGraphSyncFailed`, with what it printed; one that cannot be run or that
 * a signal ends fails as its process does.
 */
export const syncIndex = Effect.fn('syncIndex')(function* (bin: string, root: string) {
  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make(bin, ['sync', root], {
      cwd: root,
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  yield* checkSynced(exitCode, String.trim(String.concat(stdout, stderr)));
});

/**
 * The lock of the syncs of an index: its `file`, and how long it may go unchanged before it counts as left behind by a
 * sync that stopped without removing it (`staleAfter`).
 */
export interface SyncLock {
  readonly file: string;
  readonly staleAfter: Duration.Duration;
}

/**
 * Moves a lock left behind aside and removes it: false when another call moved it first, and so takes it.
 */
const retireLock = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const retired = `${file}.stale`;

  const moved = yield* fileSystem.rename(file, retired).pipe(
    Effect.as(true),
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(false);
    }),
  );

  if (moved) {
    yield* fileSystem.remove(retired, {
      force: true,
    });
  }

  return moved;
});

/**
 * Takes the sync lock ({@link claimFile}): true when this call holds it. A lock unchanged for longer than its
 * `staleAfter` is moved aside, which of two calls only one does, and claimed anew; one that changed more recently
 * stands for a sync that still runs.
 */
const takeSyncLock = Effect.fnUntraced(function* ({ file, staleAfter }: SyncLock) {
  const claimed = yield* claimFile(file);

  if (claimed) {
    return true;
  }

  const idle = yield* idleSince(file);

  if (!Option.exists(idle, Duration.isGreaterThan(staleAfter)) || !(yield* retireLock(file))) {
    return false;
  }

  return yield* claimFile(file);
});

/**
 * Syncs the index of the repository at `root` as {@link syncIndex} does, unless another call's sync holds the `lock`,
 * which this sync holds until it ends: false when it skipped the sync ({@link takeSyncLock}).
 */
export const syncIndexAlone = Effect.fn('syncIndexAlone')(function* (bin: string, root: string, lock: SyncLock) {
  const fileSystem = yield* FileSystem.FileSystem;
  const taken = yield* takeSyncLock(lock);

  if (!taken) {
    return false;
  }

  yield* syncIndex(bin, root).pipe(
    Effect.ensuring(
      Effect.ignore(
        fileSystem.remove(lock.file, {
          force: true,
        }),
      ),
    ),
  );

  return true;
});

/**
 * The first `codegraph` command of `bins` that exists; none in a checkout without any (a git worktree without
 * `node_modules`).
 */
export const installedCodeGraph = Effect.fn('installedCodeGraph')(function* (bins: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Effect.findFirst(bins, (bin) => {
    return fileSystem.exists(bin);
  });
});
