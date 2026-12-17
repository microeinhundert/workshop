import { pretestProgram, runKitProgram } from '@microeinhundert/bundle-freshness';

import { withBuildDebug } from './build-debug.ts';
import { BUNDLE } from './bundle-config.ts';
import { buildFilesDepartureProblem } from './bundle-problem.ts';

/**
 * The package's `pretest` step (`pretestProgram` of `@microeinhundert/bundle-freshness`): builds the bundle
 * (`npm run build`) when it is missing or built from other sources than the current ones, and does nothing when it is
 * current.
 */
runKitProgram(
  withBuildDebug(
    pretestProgram(import.meta.dirname, BUNDLE, {
      build: {
        args: ['tooling/pack/build.ts'],
        command: 'node',
      },
      further: buildFilesDepartureProblem,
      name: 'harness-kit',
    }),
  ),
);
