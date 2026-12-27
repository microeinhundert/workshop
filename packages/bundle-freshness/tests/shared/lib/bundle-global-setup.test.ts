import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Function, MutableRef, Path, String } from 'effect';

import { bundleGlobalSetup, type GlobalSetupBuild, type SetupProject } from '#src/shared/lib/bundle-global-setup.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/bundle-hashes.ts';
import type { BuildCommand } from '#src/shared/lib/run-build.ts';
import { kitPackage } from '#tests/helpers/kit-package.ts';
import { ENSURE_BUILT_SERVICES, STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * How long a case that runs a build may run: starting Node, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * A build that writes the bundle into `dist/` of the package it runs in, as the global setup's build command.
 */
const BUILD_SCRIPT = `import { mkdirSync, writeFileSync } from 'node:fs';\nmkdirSync('dist', { recursive: true });\nwriteFileSync('dist/cli.mjs', '');\n`;

/**
 * The command that runs `BUILD_SCRIPT` in the package, its output kept out of the test run's.
 */
const BUILD_SCRIPT_COMMAND: BuildCommand = {
  args: ['build.mjs'],
  command: 'node',
  output: 'capture',
};

/**
 * A package whose bundle is missing while the hashes of its sources are current: what the build of `BUILD_SCRIPT`
 * leaves a current bundle in.
 */
const builtSourcesPackage = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* kitPackage({
    'build.mjs': BUILD_SCRIPT,
  });

  yield* fileSystem.makeDirectory(path.join(root, 'dist'), {
    recursive: true,
  });
  const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
  yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);

  return root;
});

/**
 * Runs a kit's Vitest global setup for the package at `root`, as Vitest runs it before the test files load, and returns
 * what it hands the tests, as `key=value` lines in the order it hands them.
 */
const runGlobalSetup = Effect.fnUntraced(function* (root: string, setup?: GlobalSetupBuild) {
  const provided = MutableRef.make(Array.empty<string>());

  const globalSetup = bundleGlobalSetup(STAGED_CONFIG, setup);

  const project: SetupProject = {
    config: {
      root,
    },
    provide: (key, value) => {
      MutableRef.update(provided, Array.append(`${key}=${value}`));
    },
  };

  yield* Effect.promise((signal) => {
    return globalSetup(project, signal);
  });

  return MutableRef.get(provided);
});

layer(ENSURE_BUILT_SERVICES, {
  excludeTestServices: true,
})('The Vitest global setup of a kit’s bundle', (it) => {
  it.effect('hands the tests what is wrong with a bundle that is not built, as `staleBundle`', () => {
    return Effect.gen(function* () {
      const root = yield* kitPackage();

      const provided = yield* runGlobalSetup(root);

      assert.lengthOf(provided, 1);
      assert.isTrue(String.startsWith(provided[0] ?? '', 'staleBundle='));
      assert.include(provided[0], 'dist/cli.mjs');
    });
  });

  it.effect(
    'builds a missing bundle where it is given the build, and hands the tests no problem',
    () => {
      return Effect.gen(function* () {
        const root = yield* builtSourcesPackage();

        const provided = yield* runGlobalSetup(root, {
          build: BUILD_SCRIPT_COMMAND,
        });

        assert.deepStrictEqual(provided, ['staleBundle=']);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'builds with the kit’s own check beside the hashes, and hands the tests no problem once both pass',
    () => {
      return Effect.gen(function* () {
        const root = yield* builtSourcesPackage();

        const provided = yield* runGlobalSetup(root, {
          build: BUILD_SCRIPT_COMMAND,
          further: Function.constant(Effect.succeedNone),
        });

        assert.deepStrictEqual(provided, ['staleBundle=']);
      });
    },
    CASE_TIMEOUT,
  );
});
