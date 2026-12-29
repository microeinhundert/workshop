import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'lint',
      options: {
        linters: [
          {
            findingsExitCode: 1,
            glob: 'web/**/*.{ts,tsx}',
            missingHint: 'run {install}',
            rerunOn: 'eslint.config.js',
            run: ['node_modules/.bin/eslint', '--no-warn-ignored', '--max-warnings=0', '{files}'],
          },
          {
            findings: 'tsc',
            glob: ['**/*.{ts,tsx}', '**/tsconfig*.json'],
            missingHint: 'run {install}',
            run: ['node_modules/.bin/tsc', '-b', '--noEmit', '--pretty', 'false'],
            whenFile: 'tsconfig.json',
          },
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
