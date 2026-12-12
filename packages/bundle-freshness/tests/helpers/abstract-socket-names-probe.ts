import { runGlobalSetup } from '@microeinhundert/test-kit/shared/lib/global-setup.ts';
import { Effect, Layer } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

import { probeAbstractSocketNames } from '#tests/helpers/abstract-socket-names.ts';

/**
 * Hands the tests whether the system binds abstract socket names (`canBindAbstractSocketNames`).
 */
const handedProbe = Effect.fnUntraced(function* (project: TestProject) {
  const binds = yield* probeAbstractSocketNames;

  yield* Effect.sync(() => {
    project.provide('canBindAbstractSocketNames', binds);
  });
});

/**
 * Vitest's global setup (`globalSetup` in `tooling/test/test-settings.ts`), run once before the test files load: it
 * probes whether the system binds abstract socket names and hands the answer to the tests (`canBindAbstractSocketNames`
 * of `tests/helpers/abstract-socket-names.ts`), so that a test that needs them skips before it runs
 * (`it.effect.skipIf`), as `other-user-probe.ts` does for another user.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedProbe(project), Layer.empty);
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly canBindAbstractSocketNames: boolean;
  }
}
