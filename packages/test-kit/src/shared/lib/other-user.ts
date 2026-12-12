import { inject } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Effect, Option } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * Runs a shell script as the user `nobody`, a user other than the one the test runs as, so that a process of the test
 * is one of another user for it; the run when the script exits 0, none where it exits otherwise, the machine has no
 * `setpriv` or the test may not become another user.
 */
export const probeAsNobody = Effect.fn('probeAsNobody')(function* (script: string, ...args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make('setpriv', ['--reuid=65534', '--regid=65534', '--clear-groups', 'sh', '-c', script, 'probe', ...args], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(Effect.option);

  return Option.filter(run, ({ exitCode }) => {
    return exitCode === 0;
  });
});

/**
 * Whether the run can become the user `nobody`, as the global setup `other-user-probe.ts` of this folder probed it
 * before the suites loaded; a test that needs it skips with `it.effect.skipIf(!canBecomeNobody())` instead of
 * `context.skip` inside the test, which makes the Effect test runner print an `ERROR … test is skipped` line.
 */
export const canBecomeNobody = () => {
  return inject('canBecomeNobody');
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly canBecomeNobody: boolean;
  }
}
