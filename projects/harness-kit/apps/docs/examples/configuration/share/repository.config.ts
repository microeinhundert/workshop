import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  extend: './node_modules/@acme/harness/central.config.mjs',
  permissions: {
    deny: ['Edit(/secrets/**)'],
  },
  policies: [
    {
      id: 'tests',
      options: {
        run: 'npm test',
        whenChanged: ['src/**'],
      },
      use: 'stop-command',
    },
  ],
});
