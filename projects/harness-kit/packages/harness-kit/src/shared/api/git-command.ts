import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GitFailed } from '#src/shared/model/git-failures.ts';

/**
 * How long one git command that reads a working copy may take.
 */
const GIT_TIMEOUT = Duration.seconds(10);

/**
 * How long a git command may take to stop once interrupted.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * The environment git reads with: no optional locks, so `git status` never writes the index another git holds.
 */
const GIT_ENVIRONMENT = {
  GIT_OPTIONAL_LOCKS: '0',
};

/**
 * The failure of a git command, naming it, its folder and why.
 */
const gitFailed = (root: string, args: readonly string[], why: string) => {
  return GitFailed.make({
    message: `git ${Array.join(args, ' ')} in ${root}: ${why}`,
  });
};

/**
 * Runs git with the given arguments in a working copy and gives its exit code and output, whatever the exit code; fails
 * with `GitFailed` when git cannot run, is stopped by a signal or takes longer than the given limit (10 seconds when
 * none is given).
 */
export const gitRun = Effect.fn('gitRun')(function* (root: string, args: readonly string[], timeout: Duration.Duration = GIT_TIMEOUT) {
  return yield* runProcess(
    ChildProcess.make('git', args, {
      cwd: root,
      env: GIT_ENVIRONMENT,
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(timeout),
    Effect.catchTags({
      PlatformError: (error) => {
        return Effect.fail(gitFailed(root, args, error.message));
      },
      ProcessSignalled: (error) => {
        return Effect.fail(gitFailed(root, args, `stopped by ${error.signal}`));
      },
      TimeoutError: () => {
        return Effect.fail(gitFailed(root, args, `took longer than ${Duration.format(timeout)}`));
      },
    }),
  );
});

/**
 * Runs git with the given arguments in a working copy and gives its trimmed standard output; fails with `GitFailed`
 * when git exits with an error, naming what it wrote to standard error.
 */
export const gitText = Effect.fn('gitText')(function* (root: string, args: readonly string[], timeout: Duration.Duration = GIT_TIMEOUT) {
  const run = yield* gitRun(root, args, timeout);

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* gitFailed(root, args, `exit ${run.exitCode}: ${String.trim(run.stderr)}`);
  }

  return String.trim(run.stdout);
});
