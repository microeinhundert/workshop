import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Layer, Number, Path, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { builtForTests } from '#tests/helpers/bundle-build.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#tooling/pack/source-hashes.ts';

/**
 * A package with one source file and no bundle; `build` stands in for `npm run build`: it counts its runs and writes a
 * bundle with the hashes of the sources as they are.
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

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('Bundle build before the tests', (it) => {
  it.effect('builds a bundle that is not current, so that a single test file runs without a prior `npm run build`', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      yield* builtForTests(root, ['src'], {
        build,
        leave: false,
      });

      const count = yield* Ref.get(builds);

      assert.strictEqual(count, 1);
    });
  });

  it.effect('builds nothing when told not to, leaving the stale bundle for the tests to stop on', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      yield* builtForTests(root, ['src'], {
        build,
        leave: true,
      });

      const count = yield* Ref.get(builds);

      assert.strictEqual(count, 0);
    });
  });

  it.effect('builds nothing for a current bundle', () => {
    return Effect.gen(function* () {
      const { build, builds, root } = yield* stagedPackage;

      yield* build;
      yield* builtForTests(root, ['src'], {
        build,
        leave: false,
      });

      const count = yield* Ref.get(builds);

      assert.strictEqual(count, 1);
    });
  });
});
