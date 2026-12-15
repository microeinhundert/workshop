import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer, Path, pipe, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { buildIfStale } from '#src/shared/lib/build-if-stale.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import { ENSURE_BUILT_SERVICES, STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * A package with two source files and a bundle built from them, the hashes of what it was built from beside it.
 */
const builtPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'dist/cli.mjs': '',
    // A repository root of its own, since the pretest step finds the workspaces of the repository it sits in.
    'package.json': '{"workspaces": ["packages/*"]}\n',
    'src/app/cli.ts': 'export {};\n',
    'src/app/rule.ts': 'export {};\n',
  });

  const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
  yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);

  return root;
});

/**
 * The line the pretest step of the package at `root` prints, with a build that does nothing.
 */
const pretestLine = Effect.fn('pretestLine')(function* (root: string) {
  // The console is shared by the block's tests, so only the lines this run adds are its own.
  const before = yield* TestConsole.logLines;
  yield* buildIfStale(STAGED_CONFIG, {
    build: {
      args: [],
      command: 'true',
    },
    name: 'stand-in',
    packageRoot: root,
  });

  const lines = yield* TestConsole.logLines;

  return pipe(lines, Array.drop(before.length), Array.map(globalThis.String), Array.join('\n'));
});

layer(Layer.merge(ENSURE_BUILT_SERVICES, TestConsole.layer), {
  excludeTestServices: true,
})('A pretest build of a stale bundle', (it) => {
  it.effect('names the source whose content differs from what the bundle was built from', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/rule.ts': 'export const changed = 1;\n',
      });

      const line = yield* pretestLine(root);

      assert.isTrue(String.startsWith(line, 'stand-in: the bundle was stale and is rebuilt'));
      assert.include(line, 'src/app/rule.ts differs from what dist/cli.mjs was built from');
    });
  });

  it.effect('names a source added since the build', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/added.ts': 'export {};\n',
      });

      const line = yield* pretestLine(root);

      assert.include(line, 'src/app/added.ts differs');
    });
  });

  it.effect('names a source removed since the build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtPackage;
      yield* fileSystem.remove(path.join(root, 'src', 'app', 'rule.ts'));

      const line = yield* pretestLine(root);

      assert.isTrue(String.startsWith(line, 'stand-in: the bundle was stale and is rebuilt'));
      assert.include(line, 'src/app/rule.ts differs');
    });
  });

  it.effect('prints nothing where the bundle is current', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;

      const line = yield* pretestLine(root);

      assert.strictEqual(line, '');
    });
  });
});
