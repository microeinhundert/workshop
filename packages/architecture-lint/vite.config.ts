import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  packageConfig({
    exemptions: [
      {
        // Every module is lint tooling, which Oxlint loads before any subpath import resolves, so the modules import
        // their neighbours relatively, and a rule runs no application runtime.
        files: ['src/**'],
        rules: {
          'eslint/no-restricted-imports': 'off',
          'house/no-detached-effect-run': 'off',
          'house/no-effect-promise': 'off',
          'house/no-encoded-failure-cause': 'off',
        },
      },
    ],
    test: {
      // Oxlint's RuleTester reports every rule case through the global `describe` and `it`; suites still import them
      // explicitly.
      globals: true,
    },
  }),
);
