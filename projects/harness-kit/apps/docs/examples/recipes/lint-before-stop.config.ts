import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Lint runs before the agent ends a turn that changed code, and the turn goes on until it passes.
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
        run: 'npm run --silent lint',
      },
      use: 'stop-command',
    },
  ],
});
