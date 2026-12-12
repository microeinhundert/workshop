import { NodeServices } from '@effect/platform-node';
import { bundleProblemText } from '@microeinhundert/bundle-freshness/shared/lib/bundle-setup.ts';
import { runGlobalSetup } from '@microeinhundert/test-kit/shared/lib/global-setup.ts';
import { Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vite-plus/test/node';

import { BUNDLE } from '#tooling/pack/bundle-config.ts';
import { buildFilesDepartureProblem } from '#tooling/pack/bundle-problem.ts';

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
