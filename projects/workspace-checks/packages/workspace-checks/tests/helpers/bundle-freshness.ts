import { NodeServices } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Function, Layer, Option, Path } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vitest/node';

import { bundledSources, changedSource, SOURCE_HASHES_FILE, sourceHashes } from '#tooling/pack/source-hashes.ts';

/**
 * The bundle's entry, relative to the package, which the bundled-bin tests run.
 */
const BUNDLE_ENTRY = 'dist/cli.mjs';

/**
 * What to do about a bundle that is missing or built from other sources.
 */
const BUILD_ADVICE = 'and the bundled-bin tests run the bundle, so run `npm run build` in projects/workspace-checks/packages/workspace-checks first (`npm run test` and turbo build it before the tests).';

/**
 * What the file system says of the bundle's entry, or nothing when there is none; any other failure to read it fails.
 */
const bundleInfo = Effect.fn('bundleInfo')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.stat(path.join(root, BUNDLE_ENTRY)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
});

/**
 * The hashes of the sources the bundle was built from, as the build wrote them, or nothing when it wrote none.
 */
const builtHashes = Effect.fn('builtHashes')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, SOURCE_HASHES_FILE)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
});

/**
 * What is wrong with the bundle of the package at `root` for the bundled-bin tests, given what it bundles: nothing, or
 * that it is not built, that the hashes of what it was built from are missing, or the first source that differs from
 * them (compared by content), with what to do about it; a bundle it cannot read fails.
 */
export const bundleProblem = Effect.fn('bundleProblem')(function* (root: string, sources: readonly string[]) {
  const bundle = yield* bundleInfo(root);

  if (Option.isNone(bundle)) {
    return Option.some(`${BUNDLE_ENTRY} is not built, ${BUILD_ADVICE}`);
  }

  const built = yield* builtHashes(root);
  const current = yield* sourceHashes(root, sources);

  return Option.match(built, {
    onNone: () => {
      return Option.some(`dist is not current, run build: ${SOURCE_HASHES_FILE}, which says what it was built from, is missing, ${BUILD_ADVICE}`);
    },
    onSome: (hashes) => {
      return Option.map(changedSource(hashes, current), (file) => {
        return `dist is not current, run build: ${file} differs from what ${BUNDLE_ENTRY} was built from, ${BUILD_ADVICE}`;
      });
    },
  });
});

/**
 * Hands the tests what is wrong with the bundle of the project's package, or an empty text when nothing is.
 */
const handedBundleProblem = Effect.fnUntraced(function* (project: TestProject) {
  const sources = yield* bundledSources(project.config.root);
  const problem = yield* bundleProblem(project.config.root, sources);

  yield* Effect.sync(() => {
    project.provide('staleBundle', Option.getOrElse(problem, Function.constant('')));
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it hands the tests
 * what is wrong with the bundle, if anything (`staleBundle`, empty when nothing is), so that a run that skipped the
 * `pretest` build (`npx vp test`) stops on a bundle built from other sources (`runBin` of
 * `tests/helpers/bundled-bin.ts`) instead of passing or failing against old code.
 */
export const setup = (project: TestProject) => {
  return Effect.runPromise(handedBundleProblem(project).pipe(provideBuilt(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))));
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly staleBundle: string;
  }
}
