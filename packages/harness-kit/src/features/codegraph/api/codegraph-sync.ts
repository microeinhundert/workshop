import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, FileSystem, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { CodeGraphSyncFailed } from '#src/features/codegraph/model/codegraph-failures.ts';
import { COMMAND_SHUTDOWN_GRACE } from '#src/features/session/model/session-start-deadline.ts';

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
 * What a sync runs: the `codegraph` command at `bin`, on the repository at `root`, within `timeout`.
 */
export interface SyncRequest {
  readonly bin: string;
  readonly root: string;
  readonly timeout: Duration.Duration;
}

/**
 * Runs `codegraph sync` on the root to its end.
 */
const runSync = Effect.fnUntraced(function* ({ bin, root }: SyncRequest) {
  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make(bin, ['sync', root], {
      cwd: root,
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  const run: SyncRun = {
    exitCode,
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
 * Runs the sync when its `codegraph` is installed; a checkout without it (a git worktree without `node_modules`) is
 * skipped.
 */
const syncIfInstalled = Effect.fnUntraced(function* (request: SyncRequest) {
  const fileSystem = yield* FileSystem.FileSystem;
  const installed = yield* fileSystem.exists(request.bin);

  if (!installed) {
    return 'skipped' satisfies SyncOutcome;
  }

  yield* Effect.flatMap(runSync(request), checkSynced);

  return 'synced' satisfies SyncOutcome;
});

/**
 * Brings the CodeGraph index of the repository at `root` up to date with its working tree, absorbing every edit made
 * while no CodeGraph MCP server watched it; a checkout without the `codegraph` command is skipped. Every way the sync
 * can go wrong, a crash, a signal that stopped it and its timeout included, becomes a `CodeGraphSyncFailed`, so the
 * session start always gets its context. At the timeout the sync is interrupted, which waits for the command to be
 * killed.
 */
export const syncCodeGraph = Effect.fn('syncCodeGraph')(function* (request: SyncRequest) {
  return yield* syncIfInstalled(request).pipe(
    Effect.timeout(request.timeout),
    Effect.catchTags({
      PlatformError: (cause) => {
        return Effect.fail(syncFailed(`Could not run codegraph sync: ${cause.message}`));
      },
      ProcessSignalled: (cause) => {
        return Effect.fail(syncFailed(`codegraph sync was stopped by ${cause.signal} before it finished: ${String.trim(String.concat(cause.stdout, cause.stderr))}`));
      },
      TimeoutError: () => {
        return Effect.fail(syncFailed(`codegraph sync took longer than ${Duration.format(request.timeout)}`));
      },
    }),
    Effect.catchDefect(() => {
      return Effect.fail(syncFailed('codegraph sync crashed'));
    }),
  );
});
