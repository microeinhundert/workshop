import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'lint',
      options: {
        require: {
          file: 'node_modules/.bin/eslint',
          hint: 'npm ci',
        },
        run: 'npx eslint .',
        whenChanged: ['src/**'],
      },
      use: 'stop-command',
    },
  ],
});
