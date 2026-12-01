import { runProcess, unindent } from '@studio/effect-kit';
import { DateTime, Duration, Effect, Exit, FileSystem, Function, Option, Path, pipe } from 'effect';
import { ChildProcess } from 'effect/process';

import { BUILD_ARGUMENTS, BUILD_LOG, CLEARING_STALE_AFTER, endLine, INDEX_FILE, IndexBuild, indexBuildOf, SYNC_LOCK } from '#src/features/codegraph/model/codegraph-build.ts';
import { FOLDER_MODE, STATE_FOLDER } from '#src/features/session/api/state-entry.ts';
import { COMMAND_SHUTDOWN_GRACE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The name `sh` gives the scripts below as `$0`.
 */
const SCRIPT_NAME = 'harness-kit-codegraph-index';

/**
 * Runs the command of its arguments after the first, appending everything it prints to the log the first names, then
 * appends the end line with its exit code.
 */
const BUILD_SCRIPT = unindent`
  log=$1
  shift
  "$@" </dev/null >>"$log" 2>&1
  echo "${endLine('$?')}" >>"$log"
`;

/**
 * Starts the script of its first argument, {@link BUILD_SCRIPT}, on the arguments after it in the background and ends at
 * once. The build is detached from the hook's standard streams and from hang-ups (`nohup`), and, where `setsid` is
 * installed, from the hook's session and process group too, so it outlives the hook, which Claude Code waits for no
 * longer than the Policy's deadline, at a session start or a call of `codegraph_explore`.
 */
const START_SCRIPT = unindent`
  build=$1
  shift
  if command -v setsid >/dev/null 2>&1; then
    setsid nohup sh -c "$build" "$0" "$@" </dev/null >/dev/null 2>&1 &
  else
    nohup sh -c "$build" "$0" "$@" </dev/null >/dev/null 2>&1 &
  fi
`;

/**
 * The log of the index build of the checkout with the given git dir.
 */
export const buildLogOf = Effect.fnUntraced(function* (gitDir: string) {
  const path = yield* Path.Path;

  return path.join(gitDir, STATE_FOLDER, BUILD_LOG);
});

/**
 * The lock of the syncs of the index of the checkout with the given git dir, beside its build log.
 */
export const syncLockOf = Effect.fnUntraced(function* (gitDir: string) {
  const path = yield* Path.Path;

  return path.join(gitDir, STATE_FOLDER, SYNC_LOCK);
});

/**
 * Whether the checkout at `root` has a CodeGraph index.
 */
export const hasIndex = Effect.fn('hasIndex')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(root, INDEX_FILE));
});

/**
 * How long ago the file at `file` last changed; none when it does not exist. A file the file system gives no time for
 * counts as just changed.
 */
export const idleSince = Effect.fn('idleSince')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const info = yield* fileSystem.stat(file).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );

  if (Option.isNone(info)) {
    return Option.none<Duration.Duration>();
  }

  const now = yield* DateTime.now;

  const idle = pipe(
    info.value.mtime,
    Option.flatMap(DateTime.make),
    Option.map((changed) => {
      return Duration.max(Duration.zero, DateTime.distance(changed, now));
    }),
    Option.getOrElse(Function.constant(Duration.zero)),
  );

  return Option.some(idle);
});

/**
 * Where the index build whose log is at `log` stands; none when no build was started. A log the file system gives no
 * time for counts as just changed, so its build counts as running.
 */
export const readIndexBuild = Effect.fn('readIndexBuild')(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const idle = yield* idleSince(log);

  if (Option.isNone(idle)) {
    return Option.none();
  }

  const text = yield* fileSystem.readFileString(log);

  return Option.some(indexBuildOf(text, idle.value));
});

/**
 * Creates a file the kit claims, owner-only, in the kit's folder of the git dir, as the log of a build or the lock of a
 * sync; false when it exists, so of two hook calls that try at once one gets it.
 */
export const claimFile = Effect.fnUntraced(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(log), {
    mode: FOLDER_MODE,
    recursive: true,
  });

  return yield* fileSystem
    .open(log, {
      flag: 'wx',
      mode: 0o600,
    })
    .pipe(
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
    );
}, Effect.scoped);

/**
 * The files the codegraph Policy claims and removes, as its log of a failed removal names them.
 */
export type ClaimedFile = 'build_log' | 'clearing_mutex' | 'staged_nonce' | 'sync_lock';

/**
 * Removes a file the kit claimed, of the given kind; one that is gone already is no failure, and one that cannot be
 * removed is logged (`codegraph_file_removal_failed`, with its kind and the failure's reason) and dropped.
 */
export const removeLogged = Effect.fnUntraced(function* (file: string, kind: ClaimedFile) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .remove(file, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.tapError((error) => {
        return Effect.logWarning('codegraph_file_removal_failed').pipe(
          Effect.annotateLogs({
            failure: error.reason._tag,
            kind,
          }),
        );
      }),
      Effect.ignore,
    );
});

/**
 * Removes the log of a build that did not start, so the next hook call that finds no index starts one.
 */
const removeLog = (log: string) => {
  return removeLogged(log, 'build_log');
};

/**
 * Starts the build script in the background ({@link START_SCRIPT}) and waits for the start to end.
 */
const spawnBuild = (bin: string, root: string, log: string) => {
  // Not detached: the spawner stops the process group of a detached process once it ends, the build with it.
  return runProcess(
    ChildProcess.make('sh', ['-c', START_SCRIPT, SCRIPT_NAME, BUILD_SCRIPT, log, bin, ...BUILD_ARGUMENTS, root], {
      cwd: root,
      detached: false,
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * Starts `<bin> init --yes <root>` in the checkout at `root` in the background, its output in the log at `log`, and
 * returns at once: true when it started the build, false when the log exists, as another hook call's build. The
 * build appends its end line to the log when it ends, which {@link readIndexBuild} reads. Claiming the log runs
 * uninterruptibly, and a start that fails or is interrupted, as at the Policy's deadline, removes the log again, so it
 * never stands for a build that is not running.
 */
export const startIndexBuild = Effect.fn('startIndexBuild')(function* (bin: string, root: string, log: string) {
  return yield* Effect.acquireUseRelease(
    claimFile(log),
    (created) => {
      if (!created) {
        return Effect.succeed(false);
      }

      return Effect.as(spawnBuild(bin, root, log), true);
    },
    (created, exit) => {
      if (!created || Exit.isSuccess(exit)) {
        return Effect.void;
      }

      return removeLog(log);
    },
  );
});

/**
 * Breaks a clearing mutex older than {@link CLEARING_STALE_AFTER}, which a call killed while it cleared left behind.
 */
const breakDeadMutex = Effect.fnUntraced(function* (mutex: string) {
  const idle = yield* idleSince(mutex);

  if (Option.exists(idle, Duration.isGreaterThanOrEqualTo(CLEARING_STALE_AFTER))) {
    yield* removeLogged(mutex, 'clearing_mutex');
  }
});

/**
 * Clears a file the kit claimed and its holder left behind, a stale sync lock or build log: takes the mutex
 * `<file>.clearing` (a folder), so two calls never both clear it, asks `stillStale` again under it and removes the file
 * only then, then releases the mutex. False when another call holds the mutex, after breaking one a dead clearer left;
 * true when this call held it, whether or not it removed the file. A call that then claims the file anew gets it only
 * if no other call claimed it first. It runs uninterruptibly, so a call stopped at its deadline never leaves the mutex
 * behind. `tooling/models/SyncLock.tla` checks that no two live callers ever hold the file at once.
 */
export const clearUnderMutex = Effect.fnUntraced(function* <Failure, Requirements>(file: string, stillStale: Effect.Effect<boolean, Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const mutex = `${file}.clearing`;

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
    if (yield* stillStale) {
      yield* fileSystem.remove(file);
    }
  }).pipe(Effect.ensuring(removeLogged(mutex, 'clearing_mutex')));

  return true;
}, Effect.uninterruptible);

/**
 * Starts a new build in place of the stale one whose log is at `log`, as {@link startIndexBuild} does: the stale log is
 * cleared under its mutex ({@link clearUnderMutex}), only while it still reads as stale, and then claimed anew, which
 * of two hook calls only one does. False when another hook call clears it or claimed the log first, and so starts the
 * build.
 */
export const restartIndexBuild = Effect.fn('restartIndexBuild')(function* (bin: string, root: string, log: string) {
  const stillStale = Effect.map(readIndexBuild(log), Option.exists(IndexBuild.$is('Stale')));
  const cleared = yield* clearUnderMutex(log, stillStale);

  if (!cleared) {
    return false;
  }

  return yield* startIndexBuild(bin, root, log);
});
