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
    'house/no-encoded-failure-cause': 'off',
  },
};

/**
 * Effect's Node HTTP server takes the `createServer` of `node:http`.
 */
const NODE_HTTP_SERVER: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/app/vite/loopback-server.ts'],
  rules: {
    'effecttsgo/node-builtin-import': 'off',
    'import/no-nodejs-modules': [
      'error',
      {
        allow: ['node:http'],
      },
    ],
  },
};

export default defineConfig({
  lint: {
    ...HOUSE_PRESET,
    overrides: [...(HOUSE_PRESET.overrides ?? []), BUILD_TOOLING_EXEMPTIONS, NODE_HTTP_SERVER],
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
