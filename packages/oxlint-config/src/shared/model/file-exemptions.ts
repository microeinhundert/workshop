import type { OxlintConfig } from 'vite-plus/lint';

import { RELATIVE_IMPORT_GLOBS } from './relative-imports.ts';

/**
 * Stock rules the preset relaxes or tightens for particular files: scripts and tooling may log and import freely,
 * test suites take their APIs from @effect/vitest and may group cases in long callbacks, and ambient declarations
 * need no module syntax.
 */
export const FILE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    files: ['scripts/**', 'tooling/**', 'vite.config.ts'],
    rules: {
      'eslint/no-console': 'off',
      'eslint/no-restricted-imports': 'off',
    },
  },
  {
    // Every tool loads the configuration file at a package's root (Vite, React Router, Playwright, a release) as its
    // module's default export, and scripts and tooling may export as their tool asks; `house/no-redundant-config-exemption`
    // reports a package that exempts a root configuration again.
    files: ['scripts/**', 'tooling/**', '*.config.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    files: ['tests/**/*.test.ts'],
    rules: {
      // A suite groups its cases in one describe callback; each case stays bounded by complexity and depth.
      'eslint/max-lines-per-function': 'off',
      // describe and it add two structural levels; each case keeps the general limit of three.
      'eslint/max-nested-callbacks': ['error', 5],
      'eslint/max-statements': 'off',
    },
  },
  {
    // Tests take their test APIs from @effect/vitest.
    files: ['tests/**'],
    rules: {
      'eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              importNames: ['expect'],
              message: "Assert with @effect/vitest's assert and the @effect/vitest/utils helpers.",
              name: '@effect/vitest',
            },
            {
              message: 'Import test APIs from @effect/vitest, which re-exports Vitest.',
              name: 'vite-plus/test',
            },
            {
              message: 'Import test APIs from @effect/vitest, which re-exports Vitest.',
              name: 'vitest',
            },
          ],
          patterns: [
            {
              group: RELATIVE_IMPORT_GLOBS,
              message: 'Import source through #src/, tests through #tests/, and scripts or tooling through #scripts/ or #tooling/ in a package whose `imports` defines them.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.d.ts'],
    rules: {
      // Ambient module declarations have no imports or exports by design.
      'import/unambiguous': 'off',
    },
  },
];
