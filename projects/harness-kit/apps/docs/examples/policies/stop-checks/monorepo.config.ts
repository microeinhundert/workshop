import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'tests',
      options: {
        diffBase: [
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
  ],
});
