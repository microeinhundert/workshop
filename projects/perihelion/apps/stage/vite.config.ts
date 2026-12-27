import { HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

export default defineConfig(
  packageConfig({
    exemptions: [
      {
        // The workspace is the stage in Unreal Engine and the command line that runs it.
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
      {
        // Finds clang-tidy where Homebrew puts it, beside how it is run; it waits for its split (#3021).
        files: ['src/shared/api/clang-tidy.ts'],
        rules: {
          'house/vendor-module-name': 'off',
        },
      },
    ],
    test: {
      // `src/app/cli.ts` only runs the command tree on Node's platform; the suites run the commands themselves.
      coverage: {
        ...HOUSE_COVERAGE,
        exclude: ['src/app/cli.ts'],
      },
      // The model checks run in a task of their own, `test:models`.
      exclude: [...configDefaults.exclude, 'tests/**/*.model.test.ts'],
    },
  }),
);
