import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Import pattern that bans relative paths in favor of the package's subpath imports, which Node resolves natively.
 */
const RELATIVE_IMPORT_PATTERN = { group: ['./*', '../*'], message: 'Import through #src/ or #tests/ instead of a relative path.' };

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // A hook is local tooling like the Site's `scripts/`: each runs once as its own process, with no application
    // runtime, and its failures cross no wire.
    files: ['src/**'],
    rules: {
      'studio/no-detached-effect-run': 'off',
      'studio/no-encoded-failure-cause': 'off',
    },
  },
  {
    // Vite takes its configuration as a default export.
    files: ['vite.config.ts'],
    rules: { 'import/no-default-export': 'off' },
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
    'eslint/no-restricted-imports': ['error', { patterns: [RELATIVE_IMPORT_PATTERN] }],
  },
};

export default defineConfig({
  fmt: {
    printWidth: 220,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: { sortScripts: true },
  },
  lint: PACKAGE_LINT,
  test: {
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
