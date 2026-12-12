import { NodeServices } from '@effect/platform-node';
import { bundleProblemText, ensureBundle } from '@microeinhundert/bundle-freshness/shared/lib/bundle-setup.ts';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vite-plus/test/node';

import { BUNDLE } from '#tooling/pack/bundle-config.ts';

/**
 * Builds the project's package when its bundle is not current (`ensureBundle`, which does nothing where
 * `WORKSPACE_CHECKS_TEST_NO_BUILD` is true), then hands the tests what is wrong with the bundle, or an empty text when
 * nothing is.
 */
const handedBundleProblem = Effect.fnUntraced(function* (project: TestProject) {
  const root = project.config.root;

  yield* ensureBundle(root, BUNDLE, {
    build: {
      args: ['run', '-s', 'build'],
      command: 'npm',
    },
  });

  const problem = yield* bundleProblemText(root, BUNDLE);

  yield* Effect.sync(() => {
    project.provide('staleBundle', problem);
  });
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load: it builds a bundle
 * that is missing or stale, under the build lock, so that `npx vp test` needs no prior `npm run build` and two runs
 * that start together build once, and hands the tests what is wrong with the bundle, if anything (`staleBundle`, empty
 * when nothing is), so that a run where the build is switched off (`WORKSPACE_CHECKS_TEST_NO_BUILD`) or failed to leave
 * a current bundle stops on one built from other sources (`runBin` of `tests/helpers/bundled-bin.ts`) instead of
 * passing or failing against old code.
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
