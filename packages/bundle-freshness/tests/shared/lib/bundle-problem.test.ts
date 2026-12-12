import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { changedSource } from '@microeinhundert/effect-kit';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Layer, Option, Path, String } from 'effect';
import { Digest } from 'effect/crypto';

import { bundleProblem } from '#src/shared/lib/bundle-problem.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import { STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * What is wrong with the stand-in bundle at `root`, given its sources.
 */
const standInProblem = (root: string, sources: readonly string[]) => {
  return bundleProblem(root, STAGED_CONFIG, {
    sources,
  });
};

/**
 * When the stand-in bundle was built, in seconds since the epoch.
 */
const BUILT_AT = 1_700_000_000;

/**
 * A package with one source file and a bundle built from it, the hashes of what it was built from beside it, as
 * `npm run build` leaves them.
 */
const builtPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'dist/cli.mjs': '',
    'src/app/cli.ts': 'export {};\n',
  });

  const hashes = yield* sourceHashes(root, ['src']);
  yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);

  return root;
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('Bundle freshness', (it) => {
  it.effect('finds nothing wrong with a bundle whose sources were touched since without changing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtPackage;
      yield* fileSystem.utimes(path.join(root, 'src', 'app', 'cli.ts'), BUILT_AT + 60, BUILT_AT + 60);
      yield* fileSystem.utimes(path.join(root, 'dist', 'cli.mjs'), BUILT_AT, BUILT_AT);

      const problem = yield* standInProblem(root, ['src']);

      assert.deepStrictEqual(problem, Option.none());
    });
  });

  it.effect('names the source whose content changed since the build, and says to build', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/cli.ts': 'export const changed = 1;\n',
      });

      const problem = yield* standInProblem(root, ['src']);

      assert.deepStrictEqual(problem, Option.some('dist is not current, run build: src/app/cli.ts differs from what dist/cli.mjs was built from, so run the build.'));
    });
  });

  it.effect('names a source added since the build, and asks to build a bundle without the hashes of its sources', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/added.ts': 'export {};\n',
      });

      const added = yield* standInProblem(root, ['src']);
      yield* fileSystem.remove(path.join(root, SOURCE_HASHES_FILE));
      const unhashed = yield* standInProblem(root, ['src']);

      assert.deepStrictEqual(Option.map(added, String.includes('src/app/added.ts differs')), Option.some(true));
      assert.deepStrictEqual(Option.map(unhashed, String.startsWith('dist is not current, run build: dist/sources.sha256, which says what it was built from, is missing')), Option.some(true));
    });
  });

  it.effect('says to build where there is no bundle at all', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'src/app/cli.ts': 'export {};\n',
      });

      const problem = yield* standInProblem(root, ['src']);

      assert.deepStrictEqual(Option.map(problem, String.startsWith('dist/cli.mjs is not built')), Option.some(true));
    });
  });

  it.effect('leaves an edit to the scripts of the manifest out of the hashes, and counts any other field', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': '{"name":"a","scripts":{"test":"vp test"}}\n',
      });

      const before = yield* sourceHashes(root, ['package.json']);

      yield* writeFiles(root, {
        'package.json': '{"name":"a","scripts":{"test":"vp test --run"}}\n',
      });
      const scripts = yield* sourceHashes(root, ['package.json']);

      yield* writeFiles(root, {
        'package.json': '{"name":"b","scripts":{"test":"vp test --run"}}\n',
      });
      const name = yield* sourceHashes(root, ['package.json']);

      assert.deepStrictEqual([changedSource(before, scripts), changedSource(before, name)], [Option.none(), Option.some('package.json')]);
    });
  });
});
