import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  packageConfig({
    exemptions: [
      {
        // The package is the client of a stage that runs in Unreal Engine.
        files: ['src/**'],
        rules: {
          'house/vendor-module-name': [
            'error',
            {
              subjects: ['unreal'],
            },
          ],
        },
      },
    ],
  }),
);
