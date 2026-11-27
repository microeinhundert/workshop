import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import type { OxlintConfig } from 'vite-plus/lint';

import { GENERATED_PATHS } from './project-paths.ts';

/**
 * Site files where a house rule or an Effect replacement does not apply, each with its reason.
 */
const SITE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The forwarding contract test executes the shipped plugin snippet in an isolated Node context.
    // Effect has no JavaScript VM primitive; production Worker code never imports this test helper.
    files: ['tests/helpers/image-forwarding.ts'],
    rules: {
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:vm'],
        },
      ],
    },
  },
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
    files: ['src/app/ui/entry.ts', 'src/app/ui/hydrate-entry.ts', 'src/app/ui/module-loader.ts', 'src/app/ui/page-lifecycle.ts', 'src/app/ui/page-transitions.ts'],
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
    // The Workers runtime loads the Worker as the module's default export.
    files: ['src/app/worker.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
];

/**
 * The Site's Oxlint configuration: the Studio's shared preset, the Site's architecture rule (the `site` plugin in
 * `tooling/lint/`) and the Site's own exemptions. Generated files are not linted.
 */
export const SITE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  ignorePatterns: GENERATED_PATHS,
  jsPlugins: [...(STUDIO_LINT.jsPlugins ?? []), './tooling/lint/site-plugin.ts'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...SITE_EXEMPTIONS],
  rules: {
    ...STUDIO_LINT.rules,
    'site/hexagonal-architecture': 'error',
  },
};
