import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, String } from 'effect';

import { bundleProblemText, ensureBundle, type SetupBuild } from '#src/shared/lib/bundle-setup.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import { ENSURE_BUILT_SERVICES, STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * A package with one source file and a bundle built from it, the hashes of what it was built from beside it.
 */
const builtPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'dist/cli.mjs': '',
    // A repository root of its own, since the setup finds the workspaces of the repository it sits in.
    'package.json': '{"workspaces": ["packages/*"]}\n',
    'src/app/cli.ts': 'export {};\n',
  });

  const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
  yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);

  return root;
});

/**
 * A build that fails, so that a setup that runs it fails.
 */
const FAILING_BUILD: SetupBuild = {
  build: {
    args: ['-c', 'exit 5'],
    command: 'sh',
    output: 'capture',
  },
};

layer(ENSURE_BUILT_SERVICES, {
  excludeTestServices: true,
})('The setup of a suite that needs the bundle', (it) => {
  it.effect('builds nothing where the bundle is current', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;

      const built = yield* ensureBundle(root, STAGED_CONFIG, FAILING_BUILD);

      assert.isFalse(built);
    });
  });

  it.effect('runs the build where the bundle is stale', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/cli.ts': 'export const changed = 1;\n',
      });

      const failure = yield* Effect.flip(ensureBundle(root, STAGED_CONFIG, FAILING_BUILD));

      assert.isTrue(String.startsWith(failure.message, 'the build exited 5'));
    });
  });

  it.effect('hands the tests an empty text where the bundle is current', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;

      const text = yield* bundleProblemText(root, STAGED_CONFIG);

      assert.strictEqual(text, '');
    });
  });

  it.effect('hands the tests what differs where the bundle is stale', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/cli.ts': 'export const changed = 1;\n',
      });

      const text = yield* bundleProblemText(root, STAGED_CONFIG);

      assert.include(text, 'src/app/cli.ts differs');
    });
  });

  it.effect("hands the tests what the kit's own check finds", () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;

      const text = yield* bundleProblemText(root, STAGED_CONFIG, () => {
        return Effect.succeedSome('the bundle requires a workspace');
      });

      assert.include(text, 'the bundle requires a workspace');
    });
  });
});
