import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Lint as a stop command, the way a configuration of 2.x runs it: one command for the whole project.
 */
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
