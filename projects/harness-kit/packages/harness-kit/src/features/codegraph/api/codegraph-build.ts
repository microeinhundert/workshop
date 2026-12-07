import { runProcess, unindent } from '@microeinhundert/effect-kit';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Cause, DateTime, Duration, Effect, Exit, FileSystem, Function, Option, Path, pipe, PlatformError, Scope } from 'effect';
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
 * once. The build is detached from the hook's standard streams and from hang-ups (`nohup`), and from the hook's
 * process group too: where `setsid` is installed (Linux), in a session of its own, elsewhere (macOS has no `setsid`) in
 * a process group of its own, which the job control of `set -m` gives every background job. So it outlives the hook,
 * which Claude Code waits for no longer than the Policy's deadline, at a session start or a call of `codegraph_explore`.
 */
const START_SCRIPT = unindent`
  build=$1
  shift
  if command -v setsid >/dev/null 2>&1; then
    setsid nohup sh -c "$build" "$0" "$@" </dev/null >/dev/null 2>&1 &
  else
    set -m 2>/dev/null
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

  const info = yield* fileSystem.stat(file).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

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

  const text = yield* fileSystem.readFileString(log).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  return Option.map(text, (found) => {
    return indexBuildOf(found, idle.value);
  });
});

/**
 * Removes a build log by name; one that is gone already is no failure. It runs where nothing may change the answer (a
 * release, a best-effort cleanup), so one that fails is logged (`codegraph_build_log_removal_failed`, with the
 * failure's reason) and dropped, and one that dies is dropped too.
 */
const removeLog = (log: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.remove(log, {
      force: true,
    });
  }).pipe(
    Effect.tapError((error) => {
      return Effect.logWarning('codegraph_build_log_removal_failed').pipe(
        Effect.annotateLogs({
          problem: causeProblem(error),
        }),
      );
    }),
    Effect.ignore,
    Effect.catchDefect(Function.constant(Effect.void)),
  );
};

/**
 * Creates a build log, owner-only, with an exclusive create (`wx`), and closes it: false when it exists, so of two hook
 * calls that try at once one gets it. A close that fails or dies is logged (`codegraph_build_log_close_failed`) and
 * dropped: the log exists and is this call's all the same.
 */
const createLog = Effect.fnUntraced(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const scope = yield* Scope.make();

  const created = yield* fileSystem
    .open(log, {
      flag: 'wx',
      mode: 0o600,
    })
    .pipe(
      Scope.provide(scope),
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
    );

  yield* Scope.close(scope, Exit.void).pipe(
    Effect.catchDefect(() => {
      return Effect.logWarning('codegraph_build_log_close_failed');
    }),
  );

  return created;
});

/**
 * What a claimed start answers when it gives its claim up, a newer generation existing.
 */
const CLAIM_GIVEN_UP = 'given-up';

/**
 * What a claimed start answers when it forked the build.
 */
const BUILD_FORKED = 'forked';

/**
 * What a claimed start answers when another call claimed the generation first.
 */
const CLAIM_TAKEN = 'taken';

/**
 * Whether a claim's scope ended so that its log stands for nothing and goes: the claim was given up (a newer generation
 * exists), or the call failed with a platform error before the build's process ran (the listing, or the spawn of
 * `sh`). An interruption, a defect or any failure once `sh` ran (a signal) leaves the log, which reads as running and
 * goes stale after 15 minutes, as a killed call's does.
 */
const standsForNothing = <Failure>(exit: Exit.Exit<unknown, Failure>) => {
  if (Exit.isSuccess(exit)) {
    return exit.value === CLAIM_GIVEN_UP;
  }

  return !Cause.hasInterrupts(exit.cause) && Option.exists(Cause.findErrorOption(exit.cause), PlatformError.isPlatformError);
};

/**
 * Claims a build log as a resource of the current scope: its acquisition is the exclusive create and the close
 * ({@link createLog}), which runs uninterruptibly, and its release, once the scope ends, removes the log when the
 * claim stands for nothing ({@link standsForNothing}). True when this call created the log. Telling a failure before
 * `sh` ran from one after relies on `NodeChildProcessSpawner` raising no `PlatformError` once the process spawned, other
 * than through `ProcessSignalled`; another spawner must keep that.
 */
const claimLog = (log: string) => {
  return Effect.acquireRelease(createLog(log), (created, exit) => {
    if (!created || !standsForNothing(exit)) {
      return Effect.void;
    }

    return removeLog(log);
  });
};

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
 * Lists the generations of the build log whose base path is `log` once and removes those older than `generation` by
 * those names, one at a time, each removal that fails logged and dropped.
 */
const listAndRemoveOlder = Effect.fnUntraced(function* (log: string, generation: number) {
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
 * Removes the generations older than `generation` ({@link listAndRemoveOlder}), best-effort, once the build runs: a
 * listing that fails is logged (`codegraph_build_log_listing_failed`) and one that fails or dies removes nothing.
 */
const removeOlder = (log: string, generation: number) => {
  return listAndRemoveOlder(log, generation).pipe(
    Effect.tapError((error) => {
      return Effect.logWarning('codegraph_build_log_listing_failed').pipe(
        Effect.annotateLogs({
          problem: causeProblem(error),
        }),
      );
    }),
    Effect.ignore,
    Effect.catchDefect(Function.constant(Effect.void)),
  );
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
      stderr: 'ignore',
      stdin: 'ignore',
      stdout: 'ignore',
    }),
  );
};

/**
 * The build a hook call starts: the generation it claims and the base path of the checkout's build logs.
 */
export interface NextBuild {
  readonly generation: number;
  /**
   * The base path of the checkout's build logs.
   */
  readonly log: string;
}

/**
 * In the scope of the claim of the generation's log ({@link claimLog}): lists the generations again and gives the claim
 * up when a newer one exists, since a call that stalled between reading the logs and claiming would otherwise start a
 * second build (`tooling/models/BuildGenerations.tla`); else forks the build.
 */
const claimedStart = Effect.fnUntraced(function* (bin: string, root: string, { generation, log }: NextBuild) {
  const path = yield* Path.Path;
  const file = path.join(path.dirname(log), generationName(generation));

  if (!(yield* claimLog(file))) {
    return CLAIM_TAKEN;
  }

  const latest = yield* latestGeneration(log);

  if (
    Option.exists(latest, (found) => {
      return found.number > generation;
    })
  ) {
    return CLAIM_GIVEN_UP;
  }

  yield* spawnBuild(bin, root, file);

  return BUILD_FORKED;
}, Effect.scoped);

/**
 * Starts `<bin> init --yes <root>` in the checkout at `root` in the background as the given generation of the build log
 * whose base path is `log` (`<log>.<generation>`), and returns at once: true when it started the build, false when
 * another hook call claimed that generation first or a newer one exists ({@link claimedStart}). The build appends its
 * end line to its log when it ends, which {@link readIndexBuild} reads. No file is removed before the claim, so of the
 * calls that found the same generation stale, the one whose exclusive create of the next wins starts the build. Once
 * the build runs, the older generations are removed by name, best-effort ({@link removeOlder}). Uninterruptible are
 * only the exclusive create with its close, and the release's removal; the older generations' removals run interruptibly.
 */
export const startIndexBuild = Effect.fn('startIndexBuild')(function* (bin: string, root: string, next: NextBuild) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(next.log), {
    mode: FOLDER_MODE,
    recursive: true,
  });

  const outcome = yield* claimedStart(bin, root, next);

  if (outcome !== BUILD_FORKED) {
    return false;
  }

  yield* removeOlder(next.log, next.generation);

  return true;
});
