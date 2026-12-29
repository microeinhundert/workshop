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
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
