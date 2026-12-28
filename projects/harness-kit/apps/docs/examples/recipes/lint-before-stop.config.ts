import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * ESLint runs on the files the agent changed when it ends its turn, and the turn goes on until they pass.
 */
export default defineConfig({
  policies: [
    {
      id: 'lint',
      options: {
        linters: [
          {
            preset: 'eslint',
          },
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
