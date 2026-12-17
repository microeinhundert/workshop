import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Function, Option, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

import type { GitLimits } from '#src/shared/lib/working-copy.ts';

/**
 * The program that talks to GitHub: its command line, signed in as the user (`gh auth login`) or through `GH_TOKEN`.
 */
const GH = 'gh';

/**
 * One call of GitHub's command line.
 */
export interface GhCall {
  /**
   * The arguments `gh` runs with.
   */
  readonly args: readonly string[];
  /**
   * The folder it runs in; the process's own when not given.
   */
  readonly cwd?: string | undefined;
  /**
   * The text it reads on standard input (a body for `--input -`); it reads nothing when not given.
   */
  readonly input?: string | undefined;
}

/**
 * Runs GitHub's command line under the given limits and gives its exit code and both outputs, whatever the exit code;
 * fails with `ProcessUnfinished` when `gh` cannot run, is lost, is stopped by a signal or has not ended after the
 * deadline. What an exit code and the output mean is the caller's: each words its own failure.
 */
export const ghRun = (call: GhCall, limits: GitLimits) => {
  return runBoundedProcess(
    ChildProcess.make(GH, call.args, {
      cwd: call.cwd,
      env: {
        ...limits.environment,
      },
      extendEnv: true,
      forceKillAfter: limits.grace ?? PROCESS_GRACE,
      stdin: Option.match(Option.fromUndefinedOr(call.input), {
        onNone: Function.constant<ChildProcess.CommandInput>('ignore'),
        onSome: (text) => {
          return Stream.encodeText(Stream.make(text));
        },
      }),
    }),
    limits.deadline,
  );
};
