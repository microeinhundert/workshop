import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Import pattern that bans relative paths in favor of the package's subpath imports, which Node resolves natively.
 */
const RELATIVE_IMPORT_PATTERN = {
  group: ['./*', '../*'],
  message: 'Import through #src/ or #tests/ instead of a relative path.',
};

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Vite takes its configuration as a default export.
    files: ['vite.config.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // PlatformError.systemError requires the normalized literal _tag in its foreign API's options.
    files: ['tests/helpers/unreadable-directory.ts'],
    rules: {
      'studio/no-manual-tagged-construction': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@studio/oxlint-config` with its house rules, with
 * this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  overrides: [...(STUDIO_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
  rules: {
    ...STUDIO_LINT.rules,
    'eslint/no-restricted-imports': [
      'error',
      {
        patterns: [RELATIVE_IMPORT_PATTERN],
      },
    ],
  },
};

export default defineConfig({
  lint: PACKAGE_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines and of the branches of the package's src/, all of it.
    coverage: {
      include: ['src/**/*.ts'],
      provider: 'v8',
      thresholds: {
        branches: 90,
        lines: 90,
      },
    },
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
