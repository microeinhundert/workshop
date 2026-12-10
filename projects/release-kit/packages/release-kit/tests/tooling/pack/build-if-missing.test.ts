import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path } from 'effect';

import { buildIfMissing } from '#tooling/pack/build-if-missing.ts';

/**
 * A package whose `build` script writes the given text to standard output and `dist/built.txt`, and whose build
 * script fails instead when `fail` is set.
 */
const packageWithBuild = (fail: boolean) => {
  const script = fail ? "console.log('vp pack found a cycle'); process.exitCode = 1;" : "console.log('vp pack wrote 12 files'); require('node:fs').mkdirSync('dist', { recursive: true }); require('node:fs').writeFileSync('dist/built.txt', 'built');";

  return temporaryDirectory({
    'build.cjs': script,
    'package.json': {
      name: 'stand-in',
      scripts: {
        build: 'node build.cjs',
      },
    },
  });
};

layer(NodeServices.layer)('Building a package whose output is missing', (it) => {
  it.effect('builds nothing when the output is there', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(true);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* fileSystem.makeDirectory(path.join(root, 'dist'));
      yield* fileSystem.writeFileString(path.join(root, 'dist', 'built.txt'), 'built');

      const built = yield* buildIfMissing(root, 'dist/built.txt');

      assert.isFalse(built);
    });
  });

  it.effect('builds when the output is missing, and tells it ran without the build output', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(false);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const built = yield* buildIfMissing(root, 'dist/built.txt');

      assert.isTrue(built);
      const written = yield* fileSystem.exists(path.join(root, 'dist', 'built.txt'));

      assert.isTrue(written);
    });
  });

  it.effect('fails with what the build wrote when it fails', () => {
    return Effect.gen(function* () {
      const root = yield* packageWithBuild(true);

      const failure = yield* Effect.flip(buildIfMissing(root, 'dist/built.txt'));

      assert.strictEqual(failure._tag, 'BuildFailed');
      assert.include(failure.message, 'vp pack found a cycle');
    });
  });
});
