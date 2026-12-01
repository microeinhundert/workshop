import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, FileSystem, Option, Path, Random, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { idleSince, removeLogged } from '#src/features/codegraph/api/codegraph-build.ts';
import { CLEARING_STALE_AFTER, LOCK_NONCE_RANGE } from '#src/features/codegraph/model/codegraph-build.ts';
import { CodeGraphSyncFailed } from '#src/features/codegraph/model/codegraph-failures.ts';
import { FOLDER_MODE } from '#src/features/session/api/state-entry.ts';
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
 * call that died holding it (`staleAfter`), which must be longer than any live call holds it.
 */
export interface SyncLock {
  readonly file: string;
  readonly staleAfter: Duration.Duration;
}

/**
 * A nonce that tells this call's lock from every other's: two random 31-bit numbers.
 */
const lockNonce = Effect.gen(function* () {
  const high = yield* Random.nextIntBetween(0, LOCK_NONCE_RANGE);
  const low = yield* Random.nextIntBetween(0, LOCK_NONCE_RANGE);

  return String.concat(high.toString(36), low.toString(36));
});

/**
 * Takes the lock at `file` for the call with the given nonce: writes the nonce to a file of the call's own beside the
 * lock and links it to the lock's path, which fails while the lock exists, so the lock holds its holder's nonce from
 * the moment it exists. True when the call holds it; the call's own file is removed either way.
 */
const claimLock = Effect.fnUntraced(function* (file: string, nonce: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const staged = `${file}.${nonce}`;

  yield* fileSystem.makeDirectory(path.dirname(file), {
    mode: FOLDER_MODE,
    recursive: true,
  });

  return yield* fileSystem
    .writeFileString(staged, nonce, {
      flag: 'wx',
      mode: 0o600,
    })
    .pipe(
      Effect.andThen(fileSystem.link(staged, file)),
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
      Effect.ensuring(removeLogged(staged, 'staged_nonce')),
    );
});

/**
 * The nonce the lock at `file` holds; none when it is gone.
 */
const readNonce = (file: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.readFileString(file).pipe(
      Effect.asSome,
      Effect.catchReason('PlatformError', 'NotFound', () => {
        return Effect.succeedNone;
      }),
    );
  });
};

/**
 * Whether the lock still holds the nonce `seen` and has gone unchanged for longer than its `staleAfter`.
 */
const isStillStale = Effect.fnUntraced(function* ({ file, staleAfter }: SyncLock, seen: string) {
  const nonce = yield* readNonce(file);
  const idle = yield* idleSince(file);

  return Option.contains(nonce, seen) && Option.exists(idle, Duration.isGreaterThan(staleAfter));
});

/**
 * Breaks a clearing mutex older than {@link CLEARING_STALE_AFTER}, which a call killed while it cleared left behind.
 */
const breakDeadMutex = Effect.fnUntraced(function* (mutex: string) {
  const idle = yield* idleSince(mutex);

  if (Option.exists(idle, Duration.isGreaterThanOrEqualTo(CLEARING_STALE_AFTER))) {
    yield* removeLogged(mutex, 'sync_mutex');
  }
});

/**
 * Clears the lock left behind by the holder of the nonce `seen`: takes the mutex `<lock>.clearing` (a folder), so two
 * calls never both clear, checks again that the lock still holds `seen` and is stale, and removes it only then, then
 * releases the mutex. False when another call holds the mutex, after breaking one a dead clearer left.
 * `tooling/models/SyncLock.tla` checks that no two live calls ever hold the lock at once.
 */
const clearStale = Effect.fnUntraced(function* (lock: SyncLock, seen: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const mutex = `${lock.file}.clearing`;

  const taken = yield* fileSystem
    .makeDirectory(mutex, {
      mode: FOLDER_MODE,
    })
    .pipe(
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
    );

  if (!taken) {
    yield* breakDeadMutex(mutex);

    return false;
  }

  yield* Effect.gen(function* () {
    if (yield* isStillStale(lock, seen)) {
      yield* fileSystem.remove(lock.file);
    }
  }).pipe(Effect.ensuring(removeLogged(mutex, 'sync_mutex')));

  return true;
});

/**
 * Takes the sync lock for the call with the given nonce ({@link claimLock}): true when the call holds it. A lock that
 * is held and stale is cleared ({@link clearStale}) and claimed once more; one that changed more recently stands for a
 * sync that still runs.
 */
const takeSyncLock = Effect.fnUntraced(function* (lock: SyncLock, nonce: string) {
  if (yield* claimLock(lock.file, nonce)) {
    return true;
  }

  const seen = yield* readNonce(lock.file);
  const stale = Option.isSome(seen) && (yield* isStillStale(lock, seen.value));

  if (!stale || !(yield* clearStale(lock, seen.value))) {
    return false;
  }

  return yield* claimLock(lock.file, nonce);
});

/**
 * Releases the sync lock of the call with the given nonce: removes it only while it still holds that nonce, so a lock
 * another call took over is left to that call. A removal that fails is logged and dropped.
 */
const releaseSyncLock = Effect.fnUntraced(function* (file: string, nonce: string) {
  const held = yield* readNonce(file).pipe(Effect.orElseSucceed(Option.none<string>));

  if (Option.contains(held, nonce)) {
    yield* removeLogged(file, 'sync_lock');
  }
});

/**
 * Syncs the index of the repository at `root` as {@link syncIndex} does, unless another call's sync holds the `lock`:
 * false when it skipped the sync. Taking the lock runs uninterruptibly and its release runs whatever ends the sync, so
 * a call interrupted at its deadline never leaves the lock behind.
 */
export const syncIndexAlone = Effect.fn('syncIndexAlone')(function* (bin: string, root: string, lock: SyncLock) {
  const nonce = yield* lockNonce;

  return yield* Effect.acquireUseRelease(
    takeSyncLock(lock, nonce),
    (taken) => {
      if (!taken) {
        return Effect.succeed(false);
      }

      return Effect.as(syncIndex(bin, root), true);
    },
    (taken) => {
      if (!taken) {
        return Effect.void;
      }

      return releaseSyncLock(lock.file, nonce);
    },
  );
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
