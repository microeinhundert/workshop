import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  packageConfig({
    test: {
      // The lock's tests ask whether the run can become another user and whether
      // the system binds abstract socket names, once, before the files load.
      globalSetup: ['@microeinhundert/test-kit/other-user-probe', 'tests/helpers/abstract-socket-names-probe.ts'],
    },
  }),
);
