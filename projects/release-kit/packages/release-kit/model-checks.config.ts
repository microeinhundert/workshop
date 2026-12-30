import { suitesApart } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * The configuration of `npm run test:model-checks`: the model checks alone, which run
 * `everystate` on the TLA+ models of `tooling/models/` and need no global setup. Each
 * check may take as long as the longest model needs while other suites run beside it.
 */
export default defineConfig({
  test: suitesApart('model-checks', {
    // Side by side, since the longest part of a check, whether every version settles, runs on one thread.
    sequence: {
      concurrent: true,
    },
    testTimeout: 300_000,
  }),
});
