import { defineConfig } from '@microeinhundert/harness-kit';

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
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
