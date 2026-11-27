import type { OxlintConfig } from 'vite-plus/lint';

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
      'import/no-default-export': 'off',
    },
  },
  {
    files: ['**/*.test.ts'],
    rules: {
      // A suite groups its cases in one describe callback; each case stays bounded by complexity and depth.
      'eslint/max-lines-per-function': 'off',
      // describe and it add two structural levels; each case keeps the general limit of three.
      'eslint/max-nested-callbacks': ['error', 5],
      'eslint/max-statements': 'off',
    },
  },
  {
    // Tests, colocated or below `tests/`, and published test support (`testing/` modules) take their test APIs from
    // @effect/vitest.
    files: ['src/**/*.test.ts', 'tests/**', 'testing/**'],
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
              group: ['./*', '../**'],
              message: 'Import source through #src/ and tests, scripts or tooling through #tests/, #scripts/ or #tooling/.',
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
