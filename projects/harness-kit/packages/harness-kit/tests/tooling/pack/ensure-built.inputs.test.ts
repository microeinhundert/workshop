import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { SOURCE_HASHES_FILE, sourceHashes } from '@microeinhundert/bundle-freshness/shared/lib/source-hashes.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, FileSystem, Layer, Number, Path, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { writeBuildFiles } from '#tooling/pack/build-files.ts';
import { OWN_SOURCES } from '#tooling/pack/bundle-config.ts';
import { ensureKitBuilt } from '#tooling/pack/ensure-built.ts';

/**
 * A package laid out like the kit, with a file in each place the bundle reads (`OWN_SOURCES`) and in each place it does
 * not (tests, docs, the test settings, the scripts of the manifest); `build` stands in for `npm run build`, counts its
 * runs and writes the hashes of `OWN_SOURCES`.
 */
const stagedKit = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const builds = yield* Ref.make(0);

  const root = yield* temporaryDirectory({
    'docs/bin.md': 'a\n',
    'package.json': '{"name":"kit","scripts":{"test":"vp test"}}\n',
    'src/app/cli.ts': 'export {};\n',
    'tests/app/cli.test.ts': 'export {};\n',
    'tooling/compile-hints/hints.ts': 'export {};\n',
    'tooling/test/test-settings.ts': 'export {};\n',
    'tsconfig.declarations.json': '{}\n',
    'vite.config.ts': 'export default {};\n',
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
    const hashes = yield* sourceHashes(root, OWN_SOURCES);
    yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);
    yield* writeBuildFiles(path.join(root, 'dist'));
  });

  return {
    build,
    builds,
    root,
  };
});

layer(
  Layer.mergeAll(
    NodeServices.layer,
    Digest.layerWebCrypto,
    ConfigProvider.layer(
      ConfigProvider.fromEnv({
        env: {},
      }),
    ),
  ),
)('The inputs of the bundle', (it) => {
  it.effect('are the only changes that make ensureBuilt build again: tests, docs, test settings and scripts do not count', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { build, builds, root } = yield* stagedKit;

      yield* build;
      yield* fileSystem.writeFileString(path.join(root, 'tests/app/cli.test.ts'), 'export const a = 1;\n');
      yield* fileSystem.writeFileString(path.join(root, 'docs/bin.md'), 'b\n');
      yield* fileSystem.writeFileString(path.join(root, 'tooling/test/test-settings.ts'), 'export const b = 2;\n');
      yield* fileSystem.writeFileString(path.join(root, 'package.json'), '{"name":"kit","scripts":{"test":"vp test run"}}\n');

      const built = yield* ensureKitBuilt(root, OWN_SOURCES, build);

      assert.deepStrictEqual([built, yield* Ref.get(builds)], [false, 1]);
    });
  });

  it.effect('make it build again when a source of the bundle changes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { build, builds, root } = yield* stagedKit;

      yield* build;
      yield* fileSystem.writeFileString(path.join(root, 'tooling/compile-hints/hints.ts'), 'export const c = 3;\n');

      const built = yield* ensureKitBuilt(root, OWN_SOURCES, build);

      assert.deepStrictEqual([built, yield* Ref.get(builds)], [true, 2]);
    });
  });
});
