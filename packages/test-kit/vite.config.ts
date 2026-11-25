import { RESTRICTED_GLOBALS } from '@studio/oxlint-config/effect-replacements';
import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Array } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Test support where an Effect replacement does not apply, each with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // happy-dom cannot parse the cascade layer every rule of Remix's UI kit stands in, so this setup file stubs the
    // stylesheet before each test with one that unwraps a layer it rejects, and Vitest restores the native one after
    // it. A setup file holds no tests, so its hook stands outside any suite.
    files: ['testing/css-layers.ts'],
    rules: {
      'studio/no-vitest-spies': 'off',
      'vitest/no-hooks': 'off',
      'vitest/require-top-level-describe': 'off',
    },
  },
  {
    // Effect defines `Metric.MetricRegistry` as a native `Map`, so a test's fresh registry is constructed as one.
    files: ['testing/metric-registry.ts'],
    rules: {
      'eslint/no-restricted-globals': [
        'error',
        ...Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
          return name !== 'Map';
        }),
      ],
    },
  },
  {
    // Test PNGs need synchronous deflate and CRC-32, which neither Effect nor purejsimage exposes.
    files: ['testing/png-images.ts'],
    rules: {
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:zlib'],
        },
      ],
    },
  },
];

export default defineConfig({
  lint: {
    ...STUDIO_LINT,
    overrides: [...(STUDIO_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
