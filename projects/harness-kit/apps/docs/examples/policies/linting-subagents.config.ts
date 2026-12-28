import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * ESLint at the end of the turn, and also at the end of every subagent of the type `builder`, which cleans up its own
 * changes before it reports.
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
        subagentTypes: ['builder'],
      },
      use: 'lint-on-stop',
    },
  ],
});
