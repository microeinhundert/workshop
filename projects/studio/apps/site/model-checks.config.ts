import { defineConfig } from 'vite-plus';

/**
 * The configuration of the model checks `npm run test:models` runs with Vitest: the suites that run `everystate` on a
 * TLA+ model of `tooling/models/` and assert each configuration's verdict, which need none of the Site's plugins or
 * setup. Each check may take as long as the longest model needs while other suites run beside it.
 */
export default defineConfig({
  test: {
    include: ['tests/**/*.model.test.ts'],
    name: 'models',
    testTimeout: 120_000,
  },
});
