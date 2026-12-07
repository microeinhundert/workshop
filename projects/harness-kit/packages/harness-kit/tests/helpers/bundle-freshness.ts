import { NodeServices } from '@effect/platform-node';
import { Effect, FileSystem, Function, Layer, Match, Option, Path } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vitest/node';

import { runGlobalSetup } from '#tests/helpers/global-setup.ts';
import { BUILD_FILES_FILE, type BuildFilesDeparture, buildFilesProblem } from '#tooling/pack/build-files.ts';
import { bundledSources, changedSource, SOURCE_HASHES_FILE, sourceHashes } from '#tooling/pack/source-hashes.ts';

/**
 * The bundle's entry, relative to the package, which the bundled-bin tests run.
 */
const BUNDLE_ENTRY = 'dist/cli.mjs';

/**
 * What a run of the bundled bin does with a bundle that is missing or built from other sources: stop, and say to
 * build.
 */
const BUILD_ADVICE = 'and the bundled-bin tests run the bundle, so run `npm run build` in projects/harness-kit/packages/harness-kit first (turbo builds it before the tests).';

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
 * What is wrong with the bundle's sources: that the hashes of what it was built from are missing, or the first source
 * that differs from them; nothing when they agree.
 */
const changedSources = Effect.fn('changedSources')(function* (root: string, sources: readonly string[]) {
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
 * What a departure of `dist/` from the build's list of its files says, with what to do about it.
 */
const departureProblem = ({ file, kind }: BuildFilesDeparture) => {
  return Match.value(kind).pipe(
    Match.when('foreign', () => {
      return `dist is not current, run build: dist/${file} is not among the files the build listed in ${BUILD_FILES_FILE}, another build left it (a turbo cache restore does not clear the folder), ${BUILD_ADVICE}`;
    }),
    Match.when('missing', () => {
      return `dist is not current, run build: dist/${file}, which the build listed in ${BUILD_FILES_FILE}, is missing, ${BUILD_ADVICE}`;
    }),
    Match.when('missing-list', () => {
      return `dist is not current, run build: ${BUILD_FILES_FILE}, which lists what the build wrote, is missing, ${BUILD_ADVICE}`;
    }),
    Match.exhaustive,
  );
};

/**
 * What is wrong with the bundle of the package at `root` for the bundled-bin tests, given what it bundles: nothing, or
 * that it is not built or was built from other sources than the current ones (compared by content, the first file that
 * differs named), with what to do about it; a bundle it cannot read fails.
 */
export const bundleProblem = Effect.fn('bundleProblem')(function* (root: string, sources: readonly string[]) {
  const bundle = yield* bundleInfo(root);

  if (Option.isNone(bundle)) {
    return Option.some(`${BUNDLE_ENTRY} is not built, ${BUILD_ADVICE}`);
  }

  const changed = yield* changedSources(root, sources);

  if (Option.isSome(changed)) {
    return changed;
  }

  const departure = yield* buildFilesProblem(root);

  return Option.map(departure, departureProblem);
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
 * Vitest's global setup (`globalSetup` in `tooling/test/test-settings.ts`), run once before the test files load, after
 * the build of `bundle-build.ts`: it hands the tests what is wrong with the bundle, if anything (`staleBundle`, empty
 * when nothing is), so that a bundled-bin test run where the build is switched off (`HARNESS_KIT_TEST_NO_BUILD`) or
 * failed to leave a current bundle stops on a bundle built from other sources (`tests/helpers/bundled-bin.ts`) instead
 * of failing like a regression of the code.
 */
export const setup = (project: TestProject) => {
  return runGlobalSetup(handedBundleProblem(project), Layer.merge(NodeServices.layer, Digest.layerWebCrypto));
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly staleBundle: string;
  }
}
