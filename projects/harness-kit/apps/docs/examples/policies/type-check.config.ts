import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The type check at the end of the turn, when a TypeScript file
 * changed: an error that several places have is shown once.
 */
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
