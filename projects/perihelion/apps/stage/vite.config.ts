import { HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

export default defineConfig(
  packageConfig({
    preset: {
      ...HOUSE_PRESET,
      // `reference/` holds the vendored three.js original and the page script its harness appends to it, plain browser
      // JavaScript that runs inside that page's module scope, which the formatter leaves alone too.
      ignorePatterns: [...(HOUSE_PRESET.ignorePatterns ?? []), 'reference/**'],
    },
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
