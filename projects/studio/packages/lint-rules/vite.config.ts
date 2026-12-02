import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_LINT } from '@microeinhundert/oxlint-config/preset';
import { withRulePlugins } from '@microeinhundert/oxlint-config/rule-plugins';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { STUDIO_RULES } from './src/app/studio-rules.ts';

/**
 * Where the preset's application rules do not fit this package: every module is lint tooling, which Oxlint loads
 * before any subpath import resolves, so the plugin's modules import their neighbours relatively.
 */
const TOOLING_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**'],
  rules: {
    'eslint/no-restricted-imports': 'off',
    // Oxlint loads a plugin as its module's default export.
    'import/no-default-export': 'off',
  },
};

/**
 * Vite takes its configuration as a default export.
 */
const CONFIG_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['vite.config.ts'],
  rules: {
    'import/no-default-export': 'off',
  },
};

/**
 * A rule's test names the code it checks in template strings that hold `${…}` as text.
 */
const RULE_TEST_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['tests/app/lint/**'],
  rules: {
    'eslint/no-template-curly-in-string': 'off',
  },
};

/**
 * The house preset with the Studio's own rules, which this package lints itself with as every Studio package does.
 */
const PACKAGE_LINT = withRulePlugins(HOUSE_LINT, [STUDIO_RULES]);

export default defineConfig({
  lint: {
    ...PACKAGE_LINT,
    overrides: [...(PACKAGE_LINT.overrides ?? []), TOOLING_EXEMPTIONS, CONFIG_EXEMPTIONS, RULE_TEST_EXEMPTIONS],
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of it.
    coverage: {
      enabled: COVERAGE,
      include: ['src/**/*.ts'],
      provider: 'v8',
      // A failing suite still prints the coverage table and the thresholds it misses, so one run shows both.
      reportOnFailure: true,
      thresholds: {
        branches: 90,
        functions: 90,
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
