import { bundleGlobalSetup } from '@microeinhundert/bundle-freshness';

import { BUNDLE } from '#tooling/pack/bundle-config.ts';

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load (`bundleGlobalSetup`
 * of `@microeinhundert/bundle-freshness`): it builds a bundle that is missing or stale, under the build lock, so that
 * `npx vp test` needs no prior `npm run build`, and hands the tests what is wrong with the bundle, if anything
 * (`staleBundle`), so that a run where the build is switched off (`WORKSPACE_CHECKS_TEST_NO_BUILD`) or failed to leave
 * a current bundle stops on one built from other sources instead of passing or failing against old code.
 */
export const setup = bundleGlobalSetup(BUNDLE, {
  build: {
    args: ['run', '-s', 'build'],
    command: 'npm',
  },
});
