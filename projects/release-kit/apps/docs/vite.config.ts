import { docsContributionConfig } from '@microeinhundert/docs/app/vite/vite-contribution.ts';
import { defineConfig } from 'vite-plus';

// Everything a docs contribution shares (the lint exemptions its layout needs, the test run, the page generator its
// setup runs) is `docsContributionConfig`'s; this project has nothing of its own to add.
export default defineConfig(({ mode }) => {
  return docsContributionConfig({
    directory: import.meta.dirname,
    mode,
  });
});
