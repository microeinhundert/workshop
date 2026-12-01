import { NodeServices } from '@effect/platform-node';
import { Effect, FileSystem } from 'effect';
import type { TestProject } from 'vitest/node';

/**
 * The prefix of the run's compile-cache folder in the temporary folder.
 */
export const COMPILE_CACHE_PREFIX = 'harness-kit-test-compile-cache-';

/**
 * Removes the run's compile-cache folder.
 */
const removeFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, {
    recursive: true,
  });
});

/**
 * Makes the run's compile-cache folder in the temporary folder.
 */
const madeFolder = FileSystem.FileSystem.use((fileSystem) => {
  return fileSystem.makeTempDirectory({
    prefix: COMPILE_CACHE_PREFIX,
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it makes an empty
 * folder of the run's own and hands it to the tests (`compileCache`), whose runs of the bundled bin keep Node's compile
 * cache there (`NODE_COMPILE_CACHE`, which wins over the folder the bin names; `tests/helpers/bundled-bin.ts`), so
 * neither the many projects and bundle copies the tests run nor their type-stripped configurations pile up in the
 * kit's own cache or the machine's temporary folder. The teardown it returns removes the folder once the run ends,
 * after every test has awaited the bins it ran.
 */
export const setup = (project: TestProject) => {
  const isolated = madeFolder.pipe(
    Effect.tap((made) => {
      return Effect.sync(() => {
        project.provide('compileCache', made);
      });
    }),
    Effect.map((made) => {
      return () => {
        return Effect.runPromise(removeFolder(made).pipe(Effect.provide(NodeServices.layer)));
      };
    }),
  );

  return Effect.runPromise(isolated.pipe(Effect.provide(NodeServices.layer)));
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly compileCache: string;
  }
}
