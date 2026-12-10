import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where the preset's application rules do not fit this package: every module is build tooling that Vite runs, with no
 * application runtime, so a plugin runs its own effects and its failures cross no wire.
 */
const BUILD_TOOLING_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**'],
  rules: {
    'house/no-detached-effect-run': 'off',
    'house/no-effect-promise': 'off',
    'house/no-encoded-failure-cause': 'off',
  },
};

/**
 * Where data must change in place: Vite hands its Node request to the next middleware by reference, so forwarding
 * edited headers means editing that request's `headers` and `rawHeaders`.
 */
const NODE_REQUEST_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/features/sign-in/api/node-request.ts'],
  rules: {
    'eslint/no-param-reassign': 'off',
    'house/no-mutation': 'off',
    'typescript/no-dynamic-delete': 'off',
  },
};

export default defineConfig({
  lint: {
    ...HOUSE_PRESET,
    overrides: [...(HOUSE_PRESET.overrides ?? []), BUILD_TOOLING_EXEMPTIONS, NODE_REQUEST_EXEMPTIONS],
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it.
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
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
