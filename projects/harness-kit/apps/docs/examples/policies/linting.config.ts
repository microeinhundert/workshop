import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The project's linters at the end of the turn: ESLint on the changed files, Ruff on the changed Python files, and the
 * type check once for the project when a TypeScript file changed.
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
          {
            preset: 'tsc',
          },
          {
            preset: 'ruff',
          },
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
