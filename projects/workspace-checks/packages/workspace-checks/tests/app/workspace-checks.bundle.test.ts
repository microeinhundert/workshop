import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { distRequires } from '@microeinhundert/bundle-freshness/shared/lib/dist-requires.ts';
import { decodeManifest } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path, Record } from 'effect';

import { packageRoot } from '#tests/helpers/bundled-bin.ts';

/**
 * This package's manifest.
 */
const manifest = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* packageRoot;
  const text = yield* fileSystem.readFileString(path.join(root, 'package.json'));

  return yield* decodeManifest(text);
});

// The build fails on an import of any package that is not a dependency (`deps.onlyImport` in `vite.config.ts`), in the
// bundle and in its declarations, so this suite checks only what that option does not: the dependencies themselves, and
// a `require` of a package, which a bundled CommonJS module reaches its dependency by and `onlyImport` does not see.
layer(NodeServices.layer)('The build an install elsewhere would get', (it) => {
  it.effect('depends at run time on Effect and @effect/platform-node alone', () => {
    return Effect.gen(function* () {
      const { dependencies = {} } = yield* manifest;

      assert.deepStrictEqual(Record.keys(dependencies), ['@effect/platform-node', 'effect']);
    });
  });

  it.effect('requires no package that is not a dependency', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* packageRoot;
      const { dependencies = {} } = yield* manifest;
      const required = yield* distRequires(path.join(root, 'dist'));

      assert.deepStrictEqual(
        Array.filter(required, (name) => {
          return !Record.has(dependencies, name);
        }),
        [],
      );
    });
  });
});
