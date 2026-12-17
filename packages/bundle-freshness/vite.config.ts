import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

export default defineConfig(
  packageConfig({
    test: {
      // The lock's tests ask whether the run can become another user and whether the system binds abstract socket
      // names, once, before the files load.
      exclude: [...configDefaults.exclude, 'tests/**/*.model.test.ts'],
      globalSetup: ['@microeinhundert/test-kit/other-user-probe', 'tests/helpers/abstract-socket-names-probe.ts'],
    },
  }),
);
