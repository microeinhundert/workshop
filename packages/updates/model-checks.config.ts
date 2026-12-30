import { HOUSE_CHAI_CONFIG } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * The configuration of `npm run test:models`: only the model checks, which run
 * `everystate` on the TLA+ models of `tooling/models/` and need no global setup. Each
 * check may take as long as the longest model needs while other suites run beside it.
 */
export default defineConfig({
  test: {
    chaiConfig: HOUSE_CHAI_CONFIG,
    include: ['tests/**/*.model.test.ts'],
    name: 'models',
    // Side by side, since each check is a process of its own that runs on one thread.
    sequence: {
      concurrent: true,
    },
    testTimeout: 120_000,
  },
});
