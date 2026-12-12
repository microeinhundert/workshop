import { NodeServices } from '@effect/platform-node';
import { bundleProblem as bundleProblemOf } from '@microeinhundert/bundle-freshness/shared/lib/bundle-problem.ts';
import { bundleProblemText } from '@microeinhundert/bundle-freshness/shared/lib/bundle-setup.ts';
import { Effect, Layer, Match, Option } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vitest/node';

import { runGlobalSetup } from '#tests/helpers/global-setup.ts';
import { BUILD_FILES_FILE, type BuildFilesDeparture, buildFilesProblem } from '#tooling/pack/build-files.ts';
import { BUNDLE } from '#tooling/pack/bundle-config.ts';

/**
 * What a departure of `dist/` from the build's list of its files says, with what to do about it.
 */
const departureProblem = ({ file, kind }: BuildFilesDeparture) => {
  return Match.value(kind).pipe(
    Match.when('foreign', () => {
      return `dist is not current, run build: dist/${file} is not among the files the build listed in ${BUILD_FILES_FILE}, another build left it (a turbo cache restore does not clear the folder), ${BUNDLE.buildAdvice}`;
    }),
    Match.when('missing', () => {
      return `dist is not current, run build: dist/${file}, which the build listed in ${BUILD_FILES_FILE}, is missing, ${BUNDLE.buildAdvice}`;
    }),
    Match.when('missing-list', () => {
      return `dist is not current, run build: ${BUILD_FILES_FILE}, which lists what the build wrote, is missing, ${BUNDLE.buildAdvice}`;
    }),
    Match.exhaustive,
  );
};

/**
 * What a departure of `dist/` from the build's list of its files says, once the sources agree: nothing, or the first
 * departure, with what to do about it.
 */
export const buildFilesDepartureProblem = Effect.fn('buildFilesDepartureProblem')(function* (root: string) {
  const departure = yield* buildFilesProblem(root);

  return Option.map(departure, departureProblem);
});

/**
 * What is wrong with the bundle of the package at `root` for the bundled-bin tests, given what it bundles: nothing, or
 * that it is not built or was built from other sources than the current ones (compared by content, the first file that
 * differs named) or that `dist/` departs from the build's list of its files, with what to do about it; a bundle it
 * cannot read fails.
 */
export const bundleProblem = (root: string, sources: readonly string[]) => {
  return bundleProblemOf(root, BUNDLE, {
    further: buildFilesDepartureProblem,
    sources,
  });
};

/**
 * Hands the tests what is wrong with the bundle of the project's package, or an empty text when nothing is.
 */
const handedBundleProblem = Effect.fnUntraced(function* (project: TestProject) {
  const problem = yield* bundleProblemText(project.config.root, BUNDLE, buildFilesDepartureProblem);

  yield* Effect.sync(() => {
    project.provide('staleBundle', problem);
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
