import { Duration, Effect, FileSystem, Path, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { CodeGraphSyncFailed } from '#src/shared/model/hook-failures.ts';

/**
 * How long the sync may take before the session starts without it; a sync after a branch switch takes seconds.
 */
const SYNC_TIMEOUT = Duration.seconds(45);

/**
 * How long the sync gets to stop once it timed out, before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * The root's pinned `codegraph` command.
 */
const codeGraphBin = (path: Path.Path, root: string) => {
  return path.join(root, 'node_modules', '.bin', 'codegraph');
};

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * The failure with the given message.
 */
const syncFailed = (message: string) => {
  return CodeGraphSyncFailed.make({
    message,
  });
};

/**
 * How a sync ended: its exit code and everything it printed.
 */
interface SyncRun {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly output: string;
}

/**
 * How a sync ended without failing: the index was brought up to date, or there was no `codegraph` to sync it with.
 */
export type SyncOutcome = 'skipped' | 'synced';

/**
 * Runs the repository's pinned `codegraph sync` on the root to its end.
 */
const runSync = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const handle = yield* childProcessSpawner.spawn(
    ChildProcess.make(codeGraphBin(path, root), ['sync', root], {
      cwd: root,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 2,
  });

  const run: SyncRun = {
    exitCode: yield* handle.exitCode,
    output: String.trim(String.concat(stdout, stderr)),
  };

  return run;
});

/**
 * Fails with what the sync printed when it exited with an error.
 */
const checkSynced = ({ exitCode, output }: SyncRun) => {
  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Effect.fail(syncFailed(`codegraph sync exited with code ${exitCode}: ${output}`));
  }

  return Effect.void;
};

/**
 * Brings the CodeGraph index of the repository at `root` up to date with its working tree, absorbing every edit made
 * while no CodeGraph MCP server watched it; a checkout without its own `codegraph` (a git worktree without
 * `node_modules`) is skipped. Every way the sync can go wrong, a crash included, becomes a
 * `CodeGraphSyncFailed`, so the session start always prints its context.
 */
export const syncCodeGraph = Effect.fn('syncCodeGraph')(
  function* (root: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const installed = yield* fileSystem.exists(codeGraphBin(path, root));

    if (!installed) {
      return 'skipped' satisfies SyncOutcome;
    }

    yield* Effect.flatMap(runSync(root), checkSynced);

    return 'synced' satisfies SyncOutcome;
  },
  Effect.scoped,
  Effect.timeout(SYNC_TIMEOUT),
  (effect) => {
    return Effect.catchTags(effect, {
      PlatformError: (cause) => {
        return Effect.fail(syncFailed(`Could not run codegraph sync: ${cause.message}`));
      },
      TimeoutError: () => {
        return Effect.fail(syncFailed(`codegraph sync took longer than ${Duration.format(SYNC_TIMEOUT)}`));
      },
    });
  },
  Effect.catchDefect(() => {
    return Effect.fail(syncFailed('codegraph sync crashed'));
  }),
);
