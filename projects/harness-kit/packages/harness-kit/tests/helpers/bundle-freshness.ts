import { bundleGlobalSetup } from '@microeinhundert/bundle-freshness';

import { BUNDLE } from '#tooling/pack/bundle-config.ts';
import { buildFilesDepartureProblem } from '#tooling/pack/bundle-problem.ts';

/**
 * Vitest's global setup (`globalSetup` in `tooling/test/test-settings.ts`), run once before the test files load, after
 * the build of `bundle-build.ts` (`bundleGlobalSetup` of `@microeinhundert/bundle-freshness`): it hands the tests what
 * is wrong with the bundle, if anything (`staleBundle`, empty when nothing is), so that a bundled-bin test run where
 * the build is switched off (`HARNESS_KIT_TEST_NO_BUILD`) or failed to leave a current bundle stops on a bundle built
 * from other sources (`tests/helpers/bundled-bin.ts`) instead of failing like a regression of the code.
 */
export const setup = bundleGlobalSetup(BUNDLE, {
  further: buildFilesDepartureProblem,
});
