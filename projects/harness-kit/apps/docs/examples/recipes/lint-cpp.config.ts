import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * clang-tidy checks the C, C++ and Objective-C sources that changed before the agent ends its turn.
 */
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
