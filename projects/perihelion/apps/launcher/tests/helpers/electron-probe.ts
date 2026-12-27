import { NodeServices } from '@effect/platform-node';
import { runGlobalSetup } from '@microeinhundert/test-kit';
import { Effect } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

import { probeElectron } from '#tests/helpers/electron.ts';

/**
 * Hands the tests the path of Electron's program, where the machine can run it (`electronPath`).
 */
const handedProbe = Effect.fnUntraced(function* (project: TestProject) {
  const electronPath = yield* probeElectron;

  yield* Effect.sync(() => {
    project.provide('electronPath', electronPath);
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it looks for the
 * Electron the package pins and hands it to the tests (`electronPath` of `tests/helpers/electron.ts`), so that the test
 * that opens the Launcher skips before it runs (`it.live.skipIf`) where nothing has downloaded it.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedProbe(project), NodeServices.layer);
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly electronPath: null | string;
  }
}
