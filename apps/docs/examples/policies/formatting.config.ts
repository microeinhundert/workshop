import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Every edited file formatted by the first formatter that takes it: Ruby by standardrb where the project uses it,
 * TypeScript by the project's own `vp fmt`, and everything else by Prettier.
 */
export default defineConfig({
  policies: [
    {
      id: 'format',
      options: {
        deadlineMillis: 10_000,
        formatters: [
          {
            preset: 'standardrb',
          },
          {
            glob: ['**/*.ts', '**/*.tsx'],
            missingHint: 'run npm ci; a fresh worktree has no node_modules',
            run: ['node_modules/.bin/vp', 'fmt', '{file}'],
            whenFile: 'vite.config.ts',
          },
          {
            preset: 'prettier',
          },
        ],
      },
      use: 'format-on-edit',
    },
  ],
});
