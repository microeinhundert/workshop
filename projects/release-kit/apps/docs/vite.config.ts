import { docsContributionConfig } from '@microeinhundert/docs/vite';
import { defineConfig } from 'vite-plus';

import { PROFILE } from '#src/shared/model/profile.ts';

// Everything a docs contribution shares (the lint exemptions its layout needs, the test run, the page generator its
// setup runs) is `docsContributionConfig`'s; this project adds one exemption of its own.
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
    ],
    mode,
    profile: PROFILE,
  });
});
