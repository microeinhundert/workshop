import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import { AUTOMATION_REPORT_TEXT } from '#tests/helpers/stand-in-project.ts';

layer(NodeServices.layer)('Engine output files', (it) => {
  it.effect('clearEngineOutput removes the output of an earlier run, and passes where there is none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'Report/index.json': AUTOMATION_REPORT_TEXT,
      });

      const folder = path.join(root, 'Report');

      yield* clearEngineOutput(folder);
      yield* clearEngineOutput(folder);

      const isLeft = yield* fileSystem.exists(folder);

      assert.isFalse(isLeft);
    });
  });
});
