import { HOUSE_CHAI_CONFIG } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * The configuration of `npm run test:models`: only the model checks, which run `everystate` on the TLA+ model of
 * `tooling/models/` and need neither the bundle nor a global setup. Each check may take as long as the design's
 * configuration needs while other suites run beside it.
 */
export default defineConfig({
  test: {
    chaiConfig: HOUSE_CHAI_CONFIG,
    include: ['tests/**/*.model.test.ts'],
    name: 'models',
    testTimeout: 300_000,
  },
});
