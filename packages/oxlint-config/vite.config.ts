import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { STUDIO_LINT } from './src/studio-lint.ts';

/**
 * Where the preset's application rules do not fit this package: every module is lint tooling, which Oxlint loads
 * before any subpath import resolves, so the plugin's modules import their neighbours relatively, and a rule runs
 * no application runtime.
 */
const TOOLING_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**'],
  rules: {
    'eslint/no-console': 'off',
    'eslint/no-restricted-imports': 'off',
    // Oxlint loads a plugin as its module's default export.
    'import/no-default-export': 'off',
    'studio/no-detached-effect-run': 'off',
    'studio/no-effect-promise': 'off',
    'studio/no-encoded-failure-cause': 'off',
  },
};

export default defineConfig({
  fmt: {
    ignorePatterns: ['src/rules/LICENSE', 'src/spacing/LICENSE'],
    printWidth: 220,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: {
      sortScripts: true,
    },
  },
  lint: {
    ...STUDIO_LINT,
    overrides: [...(STUDIO_LINT.overrides ?? []), TOOLING_EXEMPTIONS],
  },
  test: {
    // Oxlint's RuleTester reports every rule case through the global `describe` and `it`; suites still import them explicitly.
    globals: true,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
