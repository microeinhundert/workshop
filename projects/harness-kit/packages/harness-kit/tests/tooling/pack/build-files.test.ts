import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Option, Path, PlatformError, String } from 'effect';

import { type BuildFilesDeparture, buildFilesProblem, writeBuildFiles } from '#tooling/pack/build-files.ts';

/**
 * The platform file system, except that a `stat` of a path ending in the given name fails as if a concurrent swap of
 * `dist/` had removed the entry after it was listed.
 */
const vanishingOnStat = Effect.fn('vanishingOnStat')(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const vanishing: FileSystem.FileSystem = {
    ...fileSystem,
    stat: (path) => {
      if (String.endsWith(path, name)) {
        return Effect.fail(
          PlatformError.systemError({
            _tag: 'NotFound',
            method: 'stat',
            module: 'FileSystem',
            pathOrDescriptor: path,
          }),
        );
      }

      return fileSystem.stat(path);
    },
  };

  return vanishing;
});

layer(NodeServices.layer)('The build files list', (it) => {
  it.effect('reports a listed file that vanished between listing dist and reading it as missing, instead of failing', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/cli.mjs': '',
        'dist/rule-A.mjs': '',
      });

      yield* writeBuildFiles(path.join(root, 'dist'));

      const vanishing = yield* vanishingOnStat('rule-A.mjs');
      const problem = yield* buildFilesProblem(root).pipe(Effect.provideService(FileSystem.FileSystem, vanishing));

      const vanished: BuildFilesDeparture = {
        file: 'rule-A.mjs',
        kind: 'missing',
      };

      assert.deepStrictEqual(problem, Option.some(vanished));
    });
  });
});
