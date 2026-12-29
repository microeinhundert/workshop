import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Two stop checks: the tests of the packages the session changed, compared with where
 * its branch left `main`, and the work committed and pushed before the agent hands off.
 */
export default defineConfig({
  policies: [
    {
      id: 'tests',
      options: {
        diffBase: [
          'session-start',
          {
            mergeBase: 'origin/main',
          },
        ],
        fallbackRun: 'npm test',
        require: {
          file: 'node_modules/.bin/turbo',
          hint: 'npm ci',
        },
        run: 'npx turbo run test --filter=...[{diff_base}]',
        whenChanged: ['apps/**', 'packages/**'],
      },
      use: 'stop-command',
    },
    {
      id: 'work-saved',
      options: {
        require: ['committed', 'pushed'],
      },
      use: 'work-saved',
    },
  ],
});
