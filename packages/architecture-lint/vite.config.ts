import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Config, Effect } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where the preset's application rules do not fit this package: every module is lint tooling, which Oxlint loads
 * before any subpath import resolves, so the modules import their neighbours relatively, and a rule runs no
 * application runtime.
 */
const TOOLING_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**'],
  rules: {
    'eslint/no-restricted-imports': 'off',
    'studio/no-detached-effect-run': 'off',
    'studio/no-effect-promise': 'off',
    'studio/no-encoded-failure-cause': 'off',
  },
};

/**
 * Whether this is the test run of `npm run test:coverage`, which sets `STUDIO_COVERAGE`; read as `Config.Boolean`. It
 * turns the coverage on here, so the script passes Vitest no flag and arguments after `npm run test:coverage --` (`run`,
 * files, `--coverage.include`) read as they would after `vp test`.
 */
const COVERAGE = Config.Boolean('STUDIO_COVERAGE').pipe(Config.withDefault(false), Effect.runSync);

export default defineConfig({
  lint: {
    ...STUDIO_LINT,
    overrides: [...(STUDIO_LINT.overrides ?? []), TOOLING_EXEMPTIONS],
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
