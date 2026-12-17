import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Path, String } from 'effect';

import { buildFilesProblem } from '#tooling/pack/build-files.ts';

/**
 * These tests read the real `dist/` of the package, not a fixture: the global setup of the suite
 * (`tests/helpers/bundle-build.ts`) builds it first, so they check what the build wrote.
 */
layer(NodeServices.layer)('The build of the package', (it) => {
  it.effect('lists the record of its sources among the files it wrote, since the list comes after the record', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const packageRoot = path.join(import.meta.dirname, '..', '..', '..');

      const listed = yield* fileSystem.readFileString(path.join(packageRoot, 'dist', 'files.txt'));

      assert.isTrue(Array.contains(String.split(listed, '\n'), 'sources.sha256'));
    });
  });

  it.effect('leaves no file in dist that the list of its files lacks', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const packageRoot = path.join(import.meta.dirname, '..', '..', '..');

      const problem = yield* buildFilesProblem(packageRoot);

      assert.deepStrictEqual(problem, Option.none());
    });
  });
});
