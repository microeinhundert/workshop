import { runProcess, unindent } from '@studio/effect-kit';
import { Array, DateTime, Duration, Effect, Exit, FileSystem, Function, Option, Path, pipe, Ref } from 'effect';
import { ChildProcess } from 'effect/process';

import { BUILD_ARGUMENTS, BUILD_LOG, endLine, generationName, generationOf, INDEX_FILE, type IndexBuild, indexBuildOf, latestOf } from '#src/features/codegraph/model/codegraph-build.ts';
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
 * The base path of the logs of the index builds of the checkout with the given git dir, whose generations are
 * `<base>.<n>` ({@link latestGeneration}).
 */
export const buildLogOf = Effect.fnUntraced(function* (gitDir: string) {
  const path = yield* Path.Path;

  return path.join(gitDir, STATE_FOLDER, BUILD_LOG);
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
 * Where the index build whose log is at `log` stands; none when no build was started or the log is gone (a newer
 * generation's build removed it). A log the file system gives no time for counts as just changed, so its build counts
 * as running.
 */
export const readIndexBuild = Effect.fn('readIndexBuild')(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const idle = yield* idleSince(log);

  if (Option.isNone(idle)) {
    return Option.none<IndexBuild>();
  }

  const text = yield* fileSystem.readFileString(log).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );

  return Option.map(text, (found) => {
    return indexBuildOf(found, idle.value);
  });
});

/**
 * Removes a build log the kit claimed; one that is gone already is no failure, and one that cannot be removed is logged
 * (`codegraph_build_log_removal_failed`, with the failure's reason) and dropped.
 */
const removeLog = Effect.fnUntraced(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .remove(log, {
      force: true,
    })
    .pipe(
      Effect.tapError((error) => {
        return Effect.logWarning('codegraph_build_log_removal_failed').pipe(
          Effect.annotateLogs({
            failure: error.reason._tag,
          }),
        );
      }),
      Effect.ignore,
    );
});

/**
 * Removes the log at `log` once the effect it guards ends other than in success (a failure, a defect, an
 * interruption), if this call created it (`created`).
 */
const removedUnlessDone = (log: string, created: Ref.Ref<boolean>) => {
  return <Value, Failure>(exit: Exit.Exit<Value, Failure>) => {
    if (Exit.isSuccess(exit)) {
      return Effect.void;
    }

    return Effect.flatMap(Ref.get(created), (claimed) => {
      if (!claimed) {
        return Effect.void;
      }

      return removeLog(log);
    });
  };
};

/**
 * Creates a build log, owner-only, in the kit's folder of the git dir: false when it exists, so of two hook calls that
 * try at once one gets it. `created` turns true with the create, the one step that runs uninterruptibly, so nothing
 * can stop the call between creating the log and knowing it did; a claim that then fails, as a close that dies, removes
 * the log again.
 */
export const claimFile = Effect.fnUntraced(function* (log: string, created: Ref.Ref<boolean>) {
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
      Effect.tap(Ref.set(created, true)),
      Effect.uninterruptible,
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
      Effect.scoped,
      Effect.onExit(removedUnlessDone(log, created)),
    );
});

/**
 * The generations of the build log whose base path is `log`, by the names in its folder; none when the folder is gone.
 */
const generationNames = Effect.fnUntraced(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readDirectory(path.dirname(log)).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );
});

/**
 * The highest generation of the build log whose base path is `log` ({@link latestOf}), with its file's path; none
 * when no build ever started.
 */
export const latestGeneration = Effect.fn('latestGeneration')(function* (log: string) {
  const path = yield* Path.Path;
  const names = yield* generationNames(log);

  return Option.map(latestOf(names), (generation) => {
    return {
      file: path.join(path.dirname(log), generation.name),
      number: generation.number,
    };
  });
});

/**
 * Removes the generations of the build log whose base path is `log` older than `generation`, by name, each removal
 * that fails logged and dropped.
 */
const removeOlder = Effect.fnUntraced(function* (log: string, generation: number) {
  const path = yield* Path.Path;
  const names = yield* generationNames(log);

  const older = pipe(
    names,
    Array.map(generationOf),
    Array.getSomes,
    Array.filter((found) => {
      return found.number < generation;
    }),
  );

  yield* Effect.forEach(
    older,
    (found) => {
      return removeLog(path.join(path.dirname(log), found.name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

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
 * Claims the given generation of the build log whose base path is `log` ({@link claimFile}) and lists the generations
 * again: true when this call holds it and no newer one exists. A claim that finds a newer generation is given up, its
 * log removed, since a call that stalled between reading the logs and claiming would otherwise start a second build
 * (`tooling/models/BuildGenerations.tla`). A failure or an interruption here removes the claimed log.
 */
const claimGeneration = Effect.fnUntraced(function* (log: string, generation: number) {
  const path = yield* Path.Path;
  const file = path.join(path.dirname(log), generationName(generation));
  const created = yield* Ref.make(false);

  return yield* Effect.gen(function* () {
    if (!(yield* claimFile(file, created))) {
      return false;
    }

    const latest = yield* latestGeneration(log);

    if (
      Option.exists(latest, (found) => {
        return found.number > generation;
      })
    ) {
      yield* removeLog(file);

      return false;
    }

    return true;
  }).pipe(Effect.onExit(removedUnlessDone(file, created)));
});

/**
 * The build a hook call starts: the base path of the checkout's build logs (`log`) and the generation it claims.
 */
export interface NextBuild {
  readonly generation: number;
  readonly log: string;
}

/**
 * Starts `<bin> init --yes <root>` in the checkout at `root` in the background as the given generation of the build log
 * whose base path is `log` (`<log>.<generation>`), and returns at once: true when it started the build, false when
 * another hook call claimed that generation first or a newer one exists ({@link claimGeneration}). The build appends
 * its end line to its log when it ends, which {@link readIndexBuild} reads. A start that fails or is interrupted, as at
 * the Policy's deadline, removes its log again, so it never stands for a build that is not running; once the build
 * runs, the older generations are removed by name, each removal best-effort. No file is removed before the claim, so
 * of the calls that found the same generation stale, the one whose exclusive create of the next wins starts the build.
 */
export const startIndexBuild = Effect.fn('startIndexBuild')(function* (bin: string, root: string, { generation, log }: NextBuild) {
  const path = yield* Path.Path;
  const file = path.join(path.dirname(log), generationName(generation));

  if (!(yield* claimGeneration(log, generation))) {
    return false;
  }

  yield* spawnBuild(bin, root, file).pipe(
    Effect.onError(() => {
      return removeLog(file);
    }),
  );
  yield* removeOlder(log, generation);

  return true;
});
