import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { type Duration, Effect, Function } from 'effect';
import { ChildProcess } from 'effect/process';

import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';
import { programVariables } from '#src/shared/api/program-lookup.ts';

/**
 * Runs a formatter's command in the folder the Policy works in, with the hook's `PATH`, to its end or its deadline,
 * whichever comes first: `true` when it ended, `false` when it was stopped at the deadline. Its exit code is ignored,
 * as a formatter that cannot format the file leaves it as it was, and its output is not even piped, so a child it
 * leaves in the background cannot hold the run open past its exit. One that cannot be started fails with
 * `ProcessNotStarted`, one whose end cannot be observed with `ProcessLost`, one a signal ended with `ProcessSignalled`.
 */
export const runFormatter = Effect.fn('runFormatter')(function* (root: string, [program, ...args]: ToolCommand, deadline: Duration.Duration) {
  const env = yield* programVariables;

  const command = ChildProcess.make(program, args, {
    cwd: root,
    env,
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stderr: 'ignore',
    stdin: 'ignore',
    stdout: 'ignore',
  });

  return yield* runBoundedProcess(command, deadline).pipe(Effect.as(true), Effect.catchReason('ProcessUnfinished', 'ProcessTimedOut', Function.constant(Effect.succeed(false))), Effect.unwrapReason('ProcessUnfinished'));
});
