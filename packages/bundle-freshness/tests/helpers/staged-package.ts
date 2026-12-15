import { NodeServices } from '@effect/platform-node';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { ConfigProvider, Duration, Effect, FileSystem, Layer, Number, Option, Path, Ref } from 'effect';
import { Digest } from 'effect/crypto';

import { bundleProblem } from '#src/shared/lib/bundle-problem.ts';
import { ensureBuilt } from '#src/shared/lib/ensure-built.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * How long the stand-in build takes, so that a second runner arrives while the first one builds.
 */
export const SLOW_BUILD = Duration.millis(300);

/**
 * What the guard is told of the stand-in package: no bundled workspace, and `src` as its own sources, the ones its
 * build hashes and {@link ensureStaged} checks.
 */
export const STAGED_CONFIG: BundleConfig = {
  buildAdvice: 'so run the build.',
  bundledWorkspaces: [],
  entry: 'dist/cli.mjs',
  noBuildVariable: 'BUNDLE_FRESHNESS_TEST_NO_BUILD',
  ownSources: ['src'],
};

/**
 * A package with one source file and no bundle; `build` stands in for `npm run build`: it counts its runs, takes
 * {@link SLOW_BUILD} and writes a bundle with the hashes of the sources as they are.
 */
export const stagedPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const builds = yield* Ref.make(0);

  const root = yield* temporaryDirectory({
    // A repository root of its own, since a kit's build finds the workspaces of the repository it sits in.
    'package.json': '{"workspaces": ["packages/*"]}\n',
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
    const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
    yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);
  });

  return {
    build,
    builds,
    root,
  };
});

/**
 * Runs `build` in the stand-in package at `root` unless its bundle is current for `src`, as a kit's `ensureBuilt` does.
 */
export const ensureStaged = <Failure, Services>(root: string, build: Effect.Effect<unknown, Failure, Services>) => {
  return Effect.map(
    ensureBuilt(root, STAGED_CONFIG, {
      build,
      problem: bundleProblem(root, STAGED_CONFIG, {
        sources: STAGED_CONFIG.ownSources,
      }),
    }),
    Option.isSome,
  );
};

/**
 * The services of the suites that run {@link stagedPackage} on a live clock, since the runners wait for one another on
 * it. The configuration adds one value on top of the environment's provider: the no-build variable reads false, so that
 * the one in the shell that runs the suite does not switch the builds off; every other variable reads as the
 * environment holds it.
 */
export const ENSURE_BUILT_SERVICES = Layer.mergeAll(
  NodeServices.layer,
  Digest.layerWebCrypto,
  ConfigProvider.layerAdd(
    ConfigProvider.fromEnv({
      env: {
        [STAGED_CONFIG.noBuildVariable]: 'false',
      },
    }),
    {
      asPrimary: true,
    },
  ),
);
