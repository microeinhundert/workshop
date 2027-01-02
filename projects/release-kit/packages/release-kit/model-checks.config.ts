import { availableParallelism } from 'node:os';

import { suitesApart } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * The configuration of `npm run test:model-checks`: the model checks alone, which run
 * `everystate` on the TLA+ models of `tooling/models/` and need no global setup. Each
 * check may take as long as the longest model needs while other suites run beside it.
 */
export default defineConfig({
  test: suitesApart('model-checks', {
    // One suite after the other, so that the limit below holds for all the checks of the package.
    fileParallelism: false,
    // Each check is a process of its own that keeps one thread busy: more of them at once than
    // the machine has threads end no sooner, and every one of them comes closer to its time limit.
    maxConcurrency: availableParallelism(),
    sequence: {
      concurrent: true,
    },
    testTimeout: 300_000,
  }),
});
