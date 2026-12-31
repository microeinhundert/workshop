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
          file: 'node_modules/.bin/nx',
          hint: 'npm ci',
        },
        run: 'npx nx affected --target=test --base={diff_base}',
        whenChanged: ['apps/**', 'packages/**'],
      },
      use: 'stop-command',
    },
  ],
});
