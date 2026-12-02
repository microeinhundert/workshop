import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Option, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { SHUTDOWN_GRACE } from '#src/shared/api/external-call.ts';

/**
 * How long a context command may take; kubectl answers `config current-context` from its config file, far sooner.
 */
const CONTEXT_TIMEOUT = Duration.seconds(5);

/**
 * The context a context command prints (`kubectl config current-context`), run in the given folder: its first line,
 * trimmed; none when it prints nothing, fails, cannot be started or takes longer than five seconds.
 */
export const lookUpContext = (argv: readonly [string, ...string[]], cwd: string) => {
  const [program, ...args] = argv;

  return runProcess(
    ChildProcess.make(program, args, {
      cwd,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(CONTEXT_TIMEOUT),
    Effect.map((run) => {
      const context = String.trim(run.stdout);

      if (run.exitCode !== ChildProcessSpawner.ExitCode(0) || String.isEmpty(context)) {
        return Option.none<string>();
      }

      return Option.some(context);
    }),
    Effect.orElseSucceed(Option.none<string>),
  );
};
