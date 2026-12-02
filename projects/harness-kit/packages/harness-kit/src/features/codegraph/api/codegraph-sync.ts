import { runProcess } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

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
 * The first `codegraph` command of `bins` that exists; none in a checkout without any (a git worktree without
 * `node_modules`).
 */
export const installedCodeGraph = Effect.fn('installedCodeGraph')(function* (bins: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Effect.findFirst(bins, (bin) => {
    return fileSystem.exists(bin);
  });
});
