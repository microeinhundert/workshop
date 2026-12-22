import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { type BuildFilesDeparture, buildFilesProblem, writeBuildFiles } from '#tooling/pack/build-files.ts';

layer(NodeServices.layer)('The build files list', (it) => {
  it.effect('reports a listed file that dist no longer holds as missing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/chunks/rule-B.mjs': '',
        'dist/cli.mjs': '',
        'dist/rule-A.mjs': '',
      });

      yield* writeBuildFiles(path.join(root, 'dist'));
      yield* fileSystem.remove(path.join(root, 'dist', 'rule-A.mjs'));

      const problem = yield* buildFilesProblem(root);

      const vanished: BuildFilesDeparture = {
        file: 'rule-A.mjs',
        kind: 'missing',
      };

      assert.deepStrictEqual(problem, Option.some(vanished));
    });
  });

  it.effect('finds nothing wrong with a dist that holds what the build wrote, the list itself left out', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/chunks/rule-B.mjs': '',
        'dist/cli.mjs': '',
      });

      yield* writeBuildFiles(path.join(root, 'dist'));

      const problem = yield* buildFilesProblem(root);

      assert.deepStrictEqual(problem, Option.none());
    });
  });
});
