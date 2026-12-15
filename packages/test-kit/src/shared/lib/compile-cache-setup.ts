import { NodeServices } from '@effect/platform-node';
import { Effect, FileSystem } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

import { runGlobalSetup } from '#src/shared/lib/global-setup.ts';

/**
 * Makes the run's compile-cache folder in the temporary folder, led by the prefix, which the run's teardown removes,
 * and hands it to the tests.
 */
const isolatedCompileCache = Effect.fnUntraced(function* (prefix: string, project: TestProject) {
  const fileSystem = yield* FileSystem.FileSystem;

  const made = yield* fileSystem.makeTempDirectoryScoped({
    prefix,
  });

  yield* Effect.sync(() => {
    project.provide('compileCache', made);
  });
});

/**
 * Vitest's global setup of a kit whose tests run its bundled bin (`globalSetup` in the package's test settings), run
 * once before the test files load: it makes an empty folder of the run's own, named after the kit by `prefix`, and
 * hands it to the tests (`compileCache`), whose runs of the bin keep Node's compile cache there (`NODE_COMPILE_CACHE`,
 * which wins over the folder the bin names), so the runs share no state through the package's `node_modules/.cache`,
 * where a stale cache could hide a difference between two builds. The teardown removes the folder once the run ends,
 * after every test has awaited the bins it ran. A setup file is
 * `export const setup = compileCacheSetup(<the kit's prefix>)`.
 */
export const compileCacheSetup = (prefix: string) => {
  return (project: TestProject) => {
    return runGlobalSetup(isolatedCompileCache(prefix, project), NodeServices.layer);
  };
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly compileCache: string;
  }
}
