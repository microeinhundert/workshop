import { NodeServices } from '@effect/platform-node';
import { runGlobalSetup } from '@microeinhundert/test-kit';
import { Effect, FileSystem } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

/**
 * The prefix of the run's compile-cache folder in the temporary folder.
 */
export const COMPILE_CACHE_PREFIX = 'workspace-checks-test-compile-cache-';

/**
 * Makes the run's compile-cache folder in the temporary folder, which the run's teardown removes, and hands it to the
 * tests.
 */
const isolatedCompileCache = Effect.fnUntraced(function* (project: TestProject) {
  const fileSystem = yield* FileSystem.FileSystem;

  const made = yield* fileSystem.makeTempDirectoryScoped({
    prefix: COMPILE_CACHE_PREFIX,
  });

  yield* Effect.sync(() => {
    project.provide('compileCache', made);
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it makes an empty
 * folder of the run's own and hands it to the tests (`compileCache`), whose runs of the package's own bin keep Node's
 * compile cache there (`NODE_COMPILE_CACHE`, which wins over the folder the bin names; `runBin` of
 * `tests/helpers/bundled-bin.ts`), so the runs share no state through the package's `node_modules/.cache`, where a
 * stale cache could hide a difference between two builds. The teardown removes the folder once the run ends.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(isolatedCompileCache(project), NodeServices.layer);
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly compileCache: string;
  }
}
