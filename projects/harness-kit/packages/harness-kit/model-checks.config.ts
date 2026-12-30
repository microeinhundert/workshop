import { HOUSE_CHAI_CONFIG } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

import { MODEL_SUITES } from '#tooling/test/test-settings.ts';

/**
 * The configuration of `npm run test:models`: only the model checks (`MODEL_SUITES`), which run `everystate` on the
 * TLA+ models and need no bundle, so none of the global setups of `tooling/test/test-settings.ts` runs. Each check may
 * take as long as the longest model needs while other suites run beside it.
 */
export default defineConfig({
  test: {
    chaiConfig: HOUSE_CHAI_CONFIG,
    include: MODEL_SUITES,
    name: 'models',
    // Side by side, since each check is a process of its own that runs on one thread.
    sequence: {
      concurrent: true,
    },
    testTimeout: 120_000,
  },
});
