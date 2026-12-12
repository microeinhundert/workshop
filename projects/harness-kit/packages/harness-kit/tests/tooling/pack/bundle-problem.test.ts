import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { SOURCE_HASHES_FILE, sourceHashes } from '@microeinhundert/bundle-freshness/shared/lib/source-hashes.ts';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Layer, Option, Path, String } from 'effect';
import { Digest } from 'effect/crypto';

import { writeBuildFiles } from '#tooling/pack/build-files.ts';
import { kitBundleProblem } from '#tooling/pack/bundle-problem.ts';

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
  yield* writeBuildFiles(path.join(root, 'dist'));

  return root;
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('Bundle freshness', (it) => {
  it.effect('finds nothing wrong with a bundle whose sources were touched since without changing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtPackage;
      const source = path.join(root, 'src', 'app', 'cli.ts');
      yield* fileSystem.utimes(source, BUILT_AT + 60, BUILT_AT + 60);
      yield* fileSystem.utimes(path.join(root, 'dist', 'cli.mjs'), BUILT_AT, BUILT_AT);

      const problem = yield* kitBundleProblem(root, ['src']);

      assert.deepStrictEqual(problem, Option.none());
    });
  });

  it.effect('names the source whose content changed since the build, and says to build', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'src/app/cli.ts': 'export const changed = 1;\n',
      });

      const problem = yield* kitBundleProblem(root, ['src']);

      assert.deepStrictEqual(
        problem,
        Option.some(
          'dist is not current, run build: src/app/cli.ts differs from what dist/cli.mjs was built from, and the bundled-bin tests run the bundle, so run `npm run build` in projects/harness-kit/packages/harness-kit first (turbo builds it before the tests).',
        ),
      );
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

      const added = yield* kitBundleProblem(root, ['src']);
      yield* fileSystem.remove(path.join(root, SOURCE_HASHES_FILE));
      const unhashed = yield* kitBundleProblem(root, ['src']);

      assert.deepStrictEqual(Option.map(added, String.includes('src/app/added.ts differs')), Option.some(true));
      assert.deepStrictEqual(Option.map(unhashed, String.startsWith('dist is not current, run build: dist/sources.sha256, which says what it was built from, is missing')), Option.some(true));
    });
  });

  it.effect('names a chunk of another build that a cache restore left in dist, and says to build', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      // The cache restore of a newer build: its files and its lists replace the same names, and the older build's chunk
      // stays.
      yield* writeFiles(root, {
        'dist/rule-OLD.mjs': 'older build',
      });

      const problem = yield* kitBundleProblem(root, ['src']);

      assert.deepStrictEqual(Option.map(problem, String.startsWith('dist is not current, run build: dist/rule-OLD.mjs is not among the files the build listed in dist/files.txt, another build left it')), Option.some(true));
    });
  });

  it.effect("counts every file below dist as the build's, with no exception for a compile cache", () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'dist/.compile-cache/v1/abc': 'cache',
      });

      const problem = yield* kitBundleProblem(root, ['src']);

      assert.deepStrictEqual(Option.map(problem, String.startsWith('dist is not current, run build: dist/.compile-cache/v1/abc is not among the files the build listed')), Option.some(true));
    });
  });

  it.effect('names a listed file that is missing, and asks to build a bundle without the list of its files', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* builtPackage;
      yield* writeFiles(root, {
        'dist/rule-NEW.mjs': 'x',
      });
      yield* writeBuildFiles(path.join(root, 'dist'));
      yield* fileSystem.remove(path.join(root, 'dist', 'rule-NEW.mjs'));
      const missing = yield* kitBundleProblem(root, ['src']);
      yield* fileSystem.remove(path.join(root, 'dist', 'files.txt'));
      const unlisted = yield* kitBundleProblem(root, ['src']);

      assert.deepStrictEqual(Option.map(missing, String.includes('dist/rule-NEW.mjs, which the build listed in dist/files.txt, is missing')), Option.some(true));
      assert.deepStrictEqual(Option.map(unlisted, String.startsWith('dist is not current, run build: dist/files.txt, which lists what the build wrote, is missing')), Option.some(true));
    });
  });

  it.effect('says to build a bundle that was never built', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'src/app/cli.ts': '',
      });

      const problem = yield* kitBundleProblem(root, ['src']);

      assert.deepStrictEqual(problem, Option.some('dist/cli.mjs is not built, and the bundled-bin tests run the bundle, so run `npm run build` in projects/harness-kit/packages/harness-kit first (turbo builds it before the tests).'));
    });
  });

  it.effect('fails where the bundle cannot be read, rather than calling it not built', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        dist: 'a file where the folder belongs',
        'src/app/cli.ts': '',
      });

      const failure = yield* Effect.flip(kitBundleProblem(root, ['src']));

      assert.deepStrictEqual([failure._tag, failure.reason._tag], ['PlatformError', 'BadResource']);
    });
  });
});
