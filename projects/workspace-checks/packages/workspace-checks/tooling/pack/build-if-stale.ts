import { pretestProgram, runKitProgram } from '@microeinhundert/bundle-freshness';

import { BUNDLE } from './bundle-config.ts';

/**
 * The package's `pretest` step (`pretestProgram` of `@microeinhundert/bundle-freshness`): builds the bundle
 * (`npm run build`) when it is missing or built from other sources than the current ones, and does nothing when it is
 * current, so `npm run test` neither runs the bundled-bin tests against an old `dist/` nor rebuilds a current one (the
 * turbo `test` task builds first, and finds it current).
 */
runKitProgram(
  pretestProgram(import.meta.dirname, BUNDLE, {
    build: {
      args: ['run', '-s', 'build'],
      command: 'npm',
    },
    name: 'workspace-checks',
  }),
);
