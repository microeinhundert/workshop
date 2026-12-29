import { docsContributionConfig } from '@microeinhundert/docs/vite';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { PROFILE } from '#src/shared/model/profile.ts';

/**
 * Where a house rule does not apply in this package beyond the layout of a docs contribution, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The functions the browser suites run inside the page are sent there as their source text, without imports or the
    // module's scope (`Array` of `effect` is undefined there, as is every import and module constant): they use the
    // page's own arrays, strings and numbers, define their helpers inside, and measure the document.
    files: ['tests/helpers/in-page-hook-flow.ts'],
    rules: {
      ...PRE_EFFECT_MODULE_RULES,
      'house/no-import-in-page-function': [
        'error',
        {
          everyFunction: true,
        },
      ],
      'unicorn/consistent-function-scoping': 'off',
    },
  },
  {
    // The central configuration of a team is JavaScript, since Node runs no TypeScript below `node_modules`, and the
    // kit takes the default export of a configuration, as it does of the `*.config.ts` beside it.
    files: ['examples/configuration/share/central.config.mjs'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // The pages document a kit that answers the hooks of Claude Code and of no other agent.
    files: ['src/**'],
    rules: {
      'house/vendor-module-name': [
        'error',
        {
          subjects: ['anthropic'],
        },
      ],
    },
  },
  {
    // The landing page's words, one of whose links leads to the page of the adapter for GitHub.
    files: ['src/shared/model/landing.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
];

export default defineConfig(({ mode }) => {
  return docsContributionConfig({
    directory: import.meta.dirname,
    exemptions: PACKAGE_EXEMPTIONS,
    mode,
    profile: PROFILE,
  });
});
