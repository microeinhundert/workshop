import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'tests',
      options: {
        run: 'npm test',
        whenChanged: ['src/**', 'tests/**'],
      },
      use: 'stop-command',
    },
  ],
});
