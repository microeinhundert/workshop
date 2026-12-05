import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Option } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * Runs a shell script as the user `nobody`, a user other than the one the test runs as, so that a process of the test
 * is one of another user for it; the run when the script exits 0, none where it exits otherwise, the machine has no
 * `setpriv` or the test may not become another user.
 */
export const probeAsNobody = Effect.fn('probeAsNobody')(function* (script: string, ...args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make('setpriv', ['--reuid=65534', '--regid=65534', '--clear-groups', 'sh', '-c', script, 'probe', ...args], {
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  ).pipe(Effect.option);

  return Option.filter(run, ({ exitCode }) => {
    return exitCode === 0;
  });
});
