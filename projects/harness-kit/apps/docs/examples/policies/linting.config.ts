import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The project's linters at the end of the turn: ESLint on the changed TypeScript files and Ruff on the changed Python
 * files, each given the files by name, and the type check once for the project when a TypeScript file changed.
 */
export default defineConfig({
  policies: [
    {
      id: 'lint',
      options: {
        linters: [
          {
            glob: ['**/*.ts', '**/*.tsx'],
            missingHint: 'run {install}; a fresh worktree has no node_modules',
            run: ['node_modules/.bin/eslint', '--max-warnings=0', '{files}'],
          },
          {
            glob: ['**/*.ts', '**/*.tsx'],
            missingHint: 'run {install}; a fresh worktree has no node_modules',
            run: ['node_modules/.bin/tsc', '--noEmit'],
            whenFile: 'tsconfig.json',
          },
          {
            glob: '**/*.py',
            missingHint: 'install Ruff',
            run: ['ruff', 'check', '{files}'],
          },
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
