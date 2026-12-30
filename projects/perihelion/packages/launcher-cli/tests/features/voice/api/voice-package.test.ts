import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Path } from 'effect';

import { voicePackageOf } from '#src/features/voice/api/voice-package.ts';
import { PACKAGED_FILES } from '#src/features/voice/model/voice-files.ts';
import { LAUNCHER_FOLDER } from '#tests/helpers/launcher-electron.ts';

layer(NodeServices.layer)('voicePackageOf', (it) => {
  it.effect('finds the package the Launcher speaks with, which holds every file the voice takes from it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* voicePackageOf(path.resolve(LAUNCHER_FOLDER));

      const missing = yield* Effect.filter(
        PACKAGED_FILES,
        ({ source }) => {
          return Effect.map(existsWhenReadable(fileSystem.exists(path.join(folder, source))), (isThere) => {
            return !isThere;
          });
        },
        {
          concurrency: 'unbounded',
        },
      );

      assert.deepStrictEqual(missing, []);
    });
  });
});
