import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Option, Path } from 'effect';

import { bundleProblem } from '#tests/helpers/bundle-freshness.ts';

/**
 * When the stand-in bundle was built, in seconds since the epoch.
 */
const BUILT_AT = 1_700_000_000;

/**
 * A package with a built bundle and one source file, the source written the given number of seconds after the bundle.
 */
const builtPackage = Effect.fn('builtPackage')(function* (sourceAfterBundle: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'dist/cli.mjs': '',
    'src/app/cli.ts': '',
  });

  yield* fileSystem.utimes(path.join(root, 'dist', 'cli.mjs'), BUILT_AT, BUILT_AT);
  yield* fileSystem.utimes(path.join(root, 'src', 'app', 'cli.ts'), BUILT_AT + sourceAfterBundle, BUILT_AT + sourceAfterBundle);

  return root;
});

layer(NodeServices.layer)('Bundle freshness', (it) => {
  it.effect('finds nothing wrong with a bundle built after its sources last changed', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage(-60);
      const problem = yield* bundleProblem(root, ['src']);

      assert.deepStrictEqual(problem, Option.none());
    });
  });

  it.effect('names the source a bundle is older than, and says to build it', () => {
    return Effect.gen(function* () {
      const root = yield* builtPackage(60);
      const problem = yield* bundleProblem(root, ['src']);

      assert.deepStrictEqual(problem, Option.some('dist is older than src, run build: dist/cli.mjs predates src/app/cli.ts, and the bundled-bin tests run the bundle, so run `npm run build` in packages/harness-kit first (turbo builds it before the tests).'));
    });
  });

  it.effect('says to build a bundle that was never built', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'src/app/cli.ts': '',
      });

      const problem = yield* bundleProblem(root, ['src']);

      assert.deepStrictEqual(problem, Option.some('dist/cli.mjs is not built, and the bundled-bin tests run the bundle, so run `npm run build` in packages/harness-kit first (turbo builds it before the tests).'));
    });
  });

  it.effect('fails where the bundle cannot be read, rather than calling it not built', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        dist: 'a file where the folder belongs',
        'src/app/cli.ts': '',
      });

      const failure = yield* Effect.flip(bundleProblem(root, ['src']));

      assert.deepStrictEqual([failure._tag, failure.reason._tag], ['PlatformError', 'BadResource']);
    });
  });
});
