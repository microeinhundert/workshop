import { runProcess } from '@studio/effect-kit';
import { Effect, FileSystem, Option, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { CodeGraphSyncFailed } from '#src/features/codegraph/model/codegraph-failures.ts';
import { COMMAND_SHUTDOWN_GRACE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * How a sync ended without failing: the index was brought up to date, or there was no `codegraph` to sync it with.
 */
export type SyncOutcome = 'skipped' | 'synced';

/**
 * The outcome of a sync whose command is not installed.
 */
const SKIPPED: SyncOutcome = 'skipped';

/**
 * The outcome of a sync that brought the index up to date.
 */
const SYNCED: SyncOutcome = 'synced';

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
 * Runs `codegraph sync` on the root to its end; fails with what it printed when it exits with an error.
 */
const runSync = Effect.fnUntraced(function* (bin: string, root: string) {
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
 * Brings the CodeGraph index of the repository at `root` up to date with its working tree, with the first `codegraph`
 * command of `bins` that exists, absorbing every edit made while no CodeGraph MCP server watched it; a checkout without
 * any (a git worktree without `node_modules`) is skipped. A sync that exits with an error fails with
 * `CodeGraphSyncFailed`; one that cannot be run or that a signal ends fails as its process does.
 */
export const syncCodeGraph = Effect.fn('syncCodeGraph')(function* (bins: readonly string[], root: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const installed = yield* Effect.findFirst(bins, (bin) => {
    return fileSystem.exists(bin);
  });

  if (Option.isNone(installed)) {
    return SKIPPED;
  }

  yield* runSync(installed.value, root);

  return SYNCED;
});
