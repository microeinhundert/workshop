import { absentWhenMissing, causeProblem, PROCESS_GRACE, type ProcessSignalled, runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, type PlatformError, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { CodeGraphSyncFailed, CodeGraphSyncUnresolved } from '#src/features/codegraph/model/codegraph-failures.ts';
import { type LockLook, LockLookSchema } from '#src/features/codegraph/model/codegraph-lock.ts';
import { isAlive } from '#src/features/gate/api/gate-processes.ts';
import type { GateFailed } from '#src/features/gate/model/gate-failures.ts';
import { pidOf } from '#src/features/gate/model/gate-run-id.ts';
import { unlessDryRun } from '#src/shared/lib/dry-run.ts';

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
 * at `bin`, running `codegraph sync` to its end, which absorbs every edit made while no CodeGraph MCP server watched
 * it. Two syncs of one index may run at once: SQLite locks the index itself, and the one it turns away exits with an
 * error ("database is locked"). A sync that exits with an error fails with `CodeGraphSyncFailed`, with what it printed;
 * one that cannot be run or that a signal ends fails as its process does.
 */
const syncIndex = Effect.fn('syncIndex')(function* (bin: string, root: string) {
  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make(bin, ['sync', root], {
      cwd: root,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  yield* checkSynced(exitCode, String.trim(String.concat(stdout, stderr)));
});

/**
 * The lock file CodeGraph's sync takes, relative to the repository
 * root. It holds the holder's process id and a bar (`252|`).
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

  const text = yield* absentWhenMissing(fileSystem.readFileString(path.join(root, LOCK_FILE)));

  return Option.flatMap(text, lockHolder);
});

/**
 * Logs a lock that could not be read or checked as a warning, with the failure.
 */
const logUnreadable = (root: string, error: GateFailed | PlatformError.PlatformError) => {
  return Effect.logWarning('codegraph_lock_read_failed').pipe(
    Effect.annotateLogs({
      problem: causeProblem(error),
      root,
    }),
  );
};

/**
 * Looks at the lock file of the index at `root` without touching it ({@link LockLook}): `Held` where
 * the process it names lives, `Gone` where that process is gone, `Unknown` where the file is gone,
 * names no process or cannot be read, or where the check cannot be run. The check is of this host: a
 * process id on another host that shares the checkout may look gone, and the id of a process that
 * died may be reused by a live one, whose lock then stays and the sync fails as before.
 */
const lockLook = Effect.fnUntraced(
  function* (root: string) {
    const holder = yield* lockHolderAt(root);

    if (Option.isNone(holder)) {
      return LockLookSchema.cases.Unknown.make({});
    }

    if (yield* isAlive(holder, Option.none())) {
      return LockLookSchema.cases.Held.make({
        pid: holder.value,
      });
    }

    return LockLookSchema.cases.Gone.make({});
  },
  (effect, root) => {
    return effect.pipe(
      Effect.tapError((error) => {
        return logUnreadable(root, error);
      }),
      Effect.orElseSucceed(() => {
        return LockLookSchema.cases.Unknown.make({});
      }),
    );
  },
);

/**
 * An unlock that could not be run or that a signal ended: logged as a warning, and counted as not removed.
 */
const notRemoved = (root: string, error: PlatformError.PlatformError | ProcessSignalled) => {
  return Effect.logWarning('codegraph_unlock_failed').pipe(
    Effect.annotateLogs({
      problem: causeProblem(error),
      root,
    }),
    Effect.as(false),
  );
};

/**
 * Removes the lock of the index at `root` with `codegraph unlock`; whether the command exited with 0. A command that
 * cannot be run or that a signal ends counts as not removed.
 */
const unlock = Effect.fn('unlock')(function* (bin: string, root: string) {
  const exited = yield* runProcess(
    ChildProcess.make(bin, ['unlock', root], {
      cwd: root,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.map(({ exitCode }) => {
      return exitCode === ChildProcessSpawner.ExitCode(0);
    }),
    Effect.catchTags({
      PlatformError: (error) => {
        return notRemoved(root, error);
      },
      ProcessSignalled: (error) => {
        return notRemoved(root, error);
      },
    }),
  );

  return exited;
});

/**
 * Fails a sync that could not be mended, with its last `failure` and how the lock stands.
 */
const unresolved = (failure: CodeGraphSyncFailed, lock: LockLook) => {
  return Effect.fail(
    CodeGraphSyncUnresolved.make({
      failure,
      lock,
    }),
  );
};

/**
 * The second sync, once the stale lock is removed: its failure ends the call, with a last look at the lock.
 */
const syncOnceMore = (bin: string, root: string) => {
  return syncIndex(bin, root).pipe(
    Effect.catchTag('CodeGraphSyncFailed', (second) => {
      return Effect.flatMap(lockLook(root), (after) => {
        return unresolved(second, after);
      });
    }),
  );
};

/**
 * The stale lock of a gone process: removed with `codegraph unlock`, then the sync runs
 * once more; an unlock that does not exit with 0 ends the call with the lock `Unknown`.
 */
const clearAndSyncAgain = Effect.fnUntraced(function* (bin: string, root: string, first: CodeGraphSyncFailed) {
  if (!(yield* unlock(bin, root))) {
    return yield* unresolved(first, LockLookSchema.cases.Unknown.make({}));
  }

  return yield* syncOnceMore(bin, root);
});

/**
 * Syncs the index like {@link syncIndex}; where the sync is turned away, looks at the lock ({@link lockLook}). A lock
 * whose process is gone is removed with `codegraph unlock` (which removes a lock without asking whether the holder
 * lives, hence the look first; it counts as removed only when it exits with 0) and the sync runs once more: at most one
 * unlock and two syncs per call. A sync that still fails ends as `CodeGraphSyncUnresolved`, with its failure and the
 * lock as a last look finds it (`Held` for a live holder, whose lock stays); a sync that cannot be run or that a signal
 * ends fails as its process does. Under a dry run (`DryRun`) no command runs and the sync counts as done.
 *
 * Two calls at once may both find the lock's process gone, and the second unlock then removes the live lock of the
 * first or of the MCP server. The kit accepts that: reading the lock again only narrows the window, and a mutex among
 * the kit's own calls does not bind the server (`tooling/models/CodeGraphLock.tla`). SQLite still serialises the
 * writes, and only an unlock of CodeGraph that compares before it removes would close it (#1498).
 */
export const syncClearingStaleLock = Effect.fn('syncClearingStaleLock')(function* (bin: string, root: string) {
  return yield* unlessDryRun(syncIndex(bin, root), undefined).pipe(
    Effect.catchTag('CodeGraphSyncFailed', (first) => {
      return Effect.gen(function* () {
        const look = yield* lockLook(root);

        return yield* LockLookSchema.match(look, {
          Gone: () => {
            return clearAndSyncAgain(bin, root, first);
          },
          Held: () => {
            return unresolved(first, look);
          },
          Unknown: () => {
            return unresolved(first, look);
          },
        });
      });
    }),
  );
});

/**
 * The first `codegraph` command of `bins` that exists; none in a
 * checkout without any (a git worktree without `node_modules`).
 */
export const installedCodeGraph = Effect.fn('installedCodeGraph')(function* (bins: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Effect.findFirst(bins, (bin) => {
    return fileSystem.exists(bin);
  });
});
