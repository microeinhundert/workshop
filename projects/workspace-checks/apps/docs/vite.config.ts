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
        // The extending guide's configuration and test import the Check constructor beside them as a reader's own
        // repository does, by its relative path: the package's `#src/` aliases are this app's, not the reader's.
        files: ['examples/extending/**'],
        rules: {
          'no-restricted-imports': 'off',
        },
      },
    ],
    mode,
    profile: PROFILE,
  });
});
