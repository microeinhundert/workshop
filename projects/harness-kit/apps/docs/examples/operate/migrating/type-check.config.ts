import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'types',
      options: {
        linters: [
          {
            findings: 'tsc',
            glob: ['**/*.ts', '**/*.tsx'],
            missingHint: 'run {install}',
            run: ['node_modules/.bin/tsc', '--noEmit'],
          },
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
