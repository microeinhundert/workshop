import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'format',
      options: {
        formatters: [
          {
            preset: 'standardrb',
          },
          {
            glob: ['**/*.ts', '**/*.tsx'],
            missingHint: 'run {install}',
            run: ['node_modules/.bin/vp', 'fmt', '{file}'],
            whenFile: 'vite.config.ts',
          },
          {
            preset: 'prettier',
          },
        ],
        shellWrites: true,
      },
      use: 'format-on-edit',
    },
  ],
});
