import { NodeServices } from '@effect/platform-node';
import { SOURCE_HASHES_FILE, sourceHashes } from '@microeinhundert/bundle-freshness/shared/lib/source-hashes.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Duration, Effect, FileSystem, Layer, Number, Path, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { writeBuildFiles } from '#tooling/pack/build-files.ts';

/**
 * How long the stand-in build takes, so that a second runner arrives while the first one builds.
 */
export const SLOW_BUILD = Duration.millis(300);

/**
 * A package with one source file and no bundle; `build` stands in for `npm run build`: it counts its runs, takes
 * {@link SLOW_BUILD} and writes a bundle with the hashes of the sources as they are.
 */
export const stagedPackage = Effect.gen(function* () {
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
    yield* Effect.sleep(SLOW_BUILD);
    yield* fileSystem.makeDirectory(path.join(root, 'dist'), {
      recursive: true,
    });
    yield* fileSystem.writeFileString(path.join(root, 'dist', 'cli.mjs'), '');
    const hashes = yield* sourceHashes(root, ['src']);
    yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);
    yield* writeBuildFiles(path.join(root, 'dist'));
  });

  return {
    build,
    builds,
    root,
  };
});

/**
 * The services of the suites that run {@link stagedPackage} on a live clock, since the runners wait for one another on
 * it. The environment is empty, so that `HARNESS_KIT_TEST_NO_BUILD=true` in the shell that runs the suite does not
 * switch the builds off.
 */
export const ENSURE_BUILT_SERVICES = Layer.mergeAll(
  NodeServices.layer,
  Digest.layerWebCrypto,
  ConfigProvider.layer(
    ConfigProvider.fromEnv({
      env: {},
    }),
  ),
);
