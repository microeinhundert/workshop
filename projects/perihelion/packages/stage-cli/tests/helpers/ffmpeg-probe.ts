import { NodeServices } from '@effect/platform-node';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { runGlobalSetup } from '@microeinhundert/test-kit';
import { Duration, Effect, Function } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import type { TestProject } from 'vite-plus/test/node';

/**
 * Hands the tests whether the machine has `ffmpeg` (`hasFfmpeg`).
 */
const handedProbe = Effect.fnUntraced(function* (project: TestProject) {
  const command = ChildProcess.make('ffmpeg', ['-version'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const hasFfmpeg = yield* runBoundedProcess(command, Duration.seconds(20)).pipe(
    Effect.map(({ exitCode }) => {
      return exitCode === ChildProcessSpawner.ExitCode(0);
    }),
    Effect.orElseSucceed(Function.constant(false)),
  );

  yield* Effect.sync(() => {
    project.provide('hasFfmpeg', hasFfmpeg);
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it looks for
 * `ffmpeg`, which CI's machines lack, so that a test that needs it skips before it runs (`it.effect.skipIf`).
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedProbe(project), NodeServices.layer);
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly hasFfmpeg: boolean;
  }
}
