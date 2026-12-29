import { docsContributionConfig } from '@microeinhundert/docs/vite';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { defineConfig } from 'vite-plus';

import { PROFILE } from '#src/shared/model/profile.ts';

// Everything a docs contribution shares (the lint exemptions its layout needs, the test run, the page generator its
// setup runs) is `docsContributionConfig`'s; this project adds two exemptions of its own.
export default defineConfig(({ mode }) => {
  return docsContributionConfig({
    directory: import.meta.dirname,
    exemptions: [
      {
        // The pages document releases that Changesets versions and GitHub Actions publishes to npm.
        files: ['src/**'],
        rules: {
          'house/vendor-module-name': [
            'error',
            {
              subjects: ['changesets', 'github', 'npm'],
            },
          ],
        },
      },
      {
        // The stand-in for `npm` that an example's command starts: a plain Node script,
        // which reads its answers and prints them before the real npm would have loaded.
        files: ['tests/fixtures/spawned/*.mjs'],
        rules: PRE_EFFECT_MODULE_RULES,
      },
    ],
    mode,
    profile: PROFILE,
  });
});
