import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Effect, Number, Option, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The id of a process that has ended: the shell of a command that prints its own id and exits.
 */
export const deadPid = Effect.gen(function* () {
  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'echo $$'], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return Number.parse(String.trim(run.stdout)).pipe(Option.getOrThrow);
});
