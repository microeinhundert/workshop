import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { CodeGraphSyncFailed } from '#src/features/codegraph/model/codegraph-failures.ts';
import { StaleLock } from '#src/features/codegraph/model/codegraph-lock.ts';
import { isAlive } from '#src/features/gate/api/gate-processes.ts';
import { pidOf } from '#src/features/gate/model/gate-run-id.ts';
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
 * Two syncs of one index may run at once: SQLite locks the index itself, and the one it turns away exits with an error
 * ("database is locked"). A sync that exits with an error fails with `CodeGraphSyncFailed`, with what it printed; one
 * that cannot be run or that a signal ends fails as its process does.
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
 * The lock file CodeGraph's sync takes, relative to the repository root. It holds the holder's process id and a bar
 * (`252|`).
 */
const LOCK_FILE = '.codegraph/codegraph.lock';

/**
 * The process id a lock file's text names; none for any other text.
 */
const lockHolder = (text: string) => {
  return pidOf(Array.headNonEmpty(String.split(text, '|')));
};

/**
 * The process the lock file at `root` names; none where the file is gone or names no process.
 */
const lockHolderAt = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* fileSystem.readFileString(path.join(root, LOCK_FILE)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  return Option.flatMap(text, lockHolder);
});

/**
 * Looks at the lock a sync was turned away by and clears it with `codegraph unlock` when the process its lock file names
 * is gone ({@link StaleLock}; `codegraph unlock` removes the lock without asking whether the holder lives, hence the
 * check here). A lock whose process lives, as the MCP server's does, stays as `Held`; a lock file that is gone, cannot
 * be read as a process id or an unlock that does not exit with 0 leaves the outcome `Unknown`, the lock as it was. A
 * lock file that cannot be read for another reason, a check or an unlock that cannot be run and one a signal ends fail
 * as their cause does. The check is of this host: a process id on another host that shares the checkout may look gone,
 * and the id of a process that died may be reused by a live one, whose lock then stays and the sync fails as before.
 */
export const clearStaleLock = Effect.fn('clearStaleLock')(function* (bin: string, root: string) {
  const holder = yield* lockHolderAt(root);

  if (Option.isNone(holder)) {
    return StaleLock.Unknown();
  }

  if (yield* isAlive(holder, Option.none())) {
    return StaleLock.Held({
      pid: holder.value,
    });
  }

  const { exitCode } = yield* runProcess(
    ChildProcess.make(bin, ['unlock', root], {
      cwd: root,
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return StaleLock.Unknown();
  }

  return StaleLock.Cleared();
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
