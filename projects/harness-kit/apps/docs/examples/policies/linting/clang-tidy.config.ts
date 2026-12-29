import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'lint',
      options: {
        linters: [
          {
            preset: 'clang-tidy',
          },
        ],
      },
      use: 'lint-on-stop',
    },
  ],
});
