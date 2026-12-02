import { NodeServices } from '@effect/platform-node';
import { assert, inject, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, pipe, String } from 'effect';

import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { COMPILE_CACHE_PREFIX } from '#tests/helpers/compile-cache-isolation.ts';

layer(NodeServices.layer)('Compile-cache isolation of the test run', (it) => {
  it.effect("keeps the compile cache of a bundled-bin run in the test run's own folder", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = inject('compileCache');

      const project = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [],
        },
      });

      const run = yield* runBundledBinIn(project, ['hook', 'UserPromptSubmit'], hookPayload('UserPromptSubmit'));

      const cached = yield* fileSystem.readDirectory(folder, {
        recursive: true,
      });

      assert.strictEqual(run.exitCode, 0);
      assert.isTrue(pipe(path.basename(folder), String.startsWith(COMPILE_CACHE_PREFIX)), folder);
      assert.isNotEmpty(cached);
    });
  });
});
