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
    // A rule's `messageId` names one of its messages in the lint plugin API, not an id of the domain.
    'studio/require-branded-ids': 'off',
  },
};

export default defineConfig({
  lint: {
    ...STUDIO_LINT,
    overrides: [...(STUDIO_LINT.overrides ?? []), TOOLING_EXEMPTIONS],
  },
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
    // Oxlint's RuleTester reports every rule case through the global `describe` and `it`; suites still import them explicitly.
    globals: true,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
