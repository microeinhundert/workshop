import { NodeServices } from '@effect/platform-node';
import { assert, inject, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, pipe, String } from 'effect';

import { binRepository, runBin } from '#tests/helpers/bundled-bin.ts';
import { COMPILE_CACHE_PREFIX } from '#tests/helpers/compile-cache-isolation.ts';

layer(NodeServices.layer)('Compile-cache isolation of the test run', (it) => {
  it.effect("keeps the compile cache of a run of the package's bin in the test run's own folder", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = inject('compileCache');

      const root = yield* binRepository({
        'workspace-checks.config.json': {
          checks: [],
        },
      });

      const run = yield* runBin(root, ['check']);

      const cached = yield* fileSystem.readDirectory(folder, {
        recursive: true,
      });

      assert.strictEqual(run.exitCode, 0);
      assert.isTrue(pipe(path.basename(folder), String.startsWith(COMPILE_CACHE_PREFIX)), folder);
      assert.isNotEmpty(cached);
    });
  });
});
