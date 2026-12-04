import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Layer, Number, Path, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { ensureBuilt } from '#tooling/pack/ensure-built.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#tooling/pack/source-hashes.ts';

/**
 * A package with one source file and the sources the bundle is built from, no bundle yet; `build` stands in for
 * `npm run build`: it counts its runs, and writes a bundle with the hashes of the sources as they are.
 */
const stagedPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const builds = yield* Ref.make(0);

  const root = yield* temporaryDirectory({
    'package.json': '{}\n',
    'src/app/cli.ts': 'export {};\n',
  });

  /**
   * The stand-in build.
   */
  const build = Effect.gen(function* () {
    yield* Ref.update(builds, Number.increment);
    yield* fileSystem.makeDirectory(path.join(root, 'dist'), {
      recursive: true,
    });
    yield* fileSystem.writeFileString(path.join(root, 'dist', 'cli.mjs'), '');
    const hashes = yield* sourceHashes(root, ['src']);
    yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);
  });

  return {
    build,
    builds,
    root,
  };
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('ensureBuilt', (it) => {
  it.effect('builds a bundle that is missing, and then builds nothing while the sources stand', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      const first = yield* ensureBuilt(root, ['src'], build);
      const second = yield* ensureBuilt(root, ['src'], build);

      assert.deepStrictEqual([first, second, yield* Ref.get(builds)], [true, false, 1]);
    });
  });

  it.effect('builds again once a source changed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { build, builds, root } = yield* stagedPackage;

      yield* ensureBuilt(root, ['src'], build);
      yield* fileSystem.writeFileString(path.join(root, 'src', 'app', 'cli.ts'), 'export const changed = 1;\n');
      const rebuilt = yield* ensureBuilt(root, ['src'], build);

      assert.deepStrictEqual([rebuilt, yield* Ref.get(builds)], [true, 2]);
    });
  });
});
