import { defineConfig } from 'vite-plus';

/**
 * The configuration of `npm run test:models`: only the model checks, which run `everystate` on the TLA+ models of
 * `tooling/models/` and need no global setup. Each check may take as long as the longest model needs while other suites
 * run beside it.
 */
export default defineConfig({
  test: {
    include: ['tests/**/*.model.test.ts'],
    name: 'models',
    testTimeout: 120_000,
  },
});
