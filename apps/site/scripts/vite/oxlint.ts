import { RESTRICTED_GLOBALS } from '@studio/oxlint-config/effect-replacements';
import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Array } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

import { GENERATED_PATHS, VENDORED_PATHS } from './project-paths.ts';

/**
 * Site files where a house rule or an Effect replacement does not apply, each with its reason.
 */
const SITE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Server rendering runs in Node here, where `EventTarget` accepts look-alike abort signals that workerd rejects.
    // The test makes Node as strict as workerd by patching the platform prototype; no seam of the code under test
    // reaches it, and the Workers pool of Vitest does not support this Vitest version.
    files: ['tests/app/http/studio-router.page-rendering.test.ts'],
    rules: {
      'studio/no-vitest-spies': 'off',
    },
  },
  {
    // The browser has no application runtime: these entry points start the page's effects.
    files: ['src/app/ui/entry.ts', 'src/app/ui/module-loader.ts', 'src/shared/ui/component-programs.ts'],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // The HTTP boundary reports every cause of a request and answers with the opaque 500.
    files: ['src/app/http/effect-boundary.ts'],
    rules: {
      'studio/no-catch-cause': 'off',
    },
  },
  {
    // Effect defines `Metric.MetricRegistry` as a native `Map`, so a test's fresh registry is constructed as one.
    files: ['tests/helpers/metric-registry.ts'],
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
    files: ['tests/helpers/png-images.ts'],
    rules: { 'import/no-nodejs-modules': ['error', { allow: ['node:zlib'] }] },
  },
  {
    // The Workers runtime loads the Worker as the module's default export.
    files: ['src/app/worker.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
];

/**
 * The Site's Oxlint configuration: the Studio's shared preset, the Site's architecture rule (the `site` plugin in
 * `tooling/lint/`) and the Site's own exemptions. Generated and vendored files are not linted.
 */
export const SITE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  ignorePatterns: [...GENERATED_PATHS, ...VENDORED_PATHS],
  jsPlugins: [...(STUDIO_LINT.jsPlugins ?? []), './tooling/lint/site-plugin.ts'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...SITE_EXEMPTIONS],
  rules: { ...STUDIO_LINT.rules, 'site/hexagonal-architecture': 'error' },
};
