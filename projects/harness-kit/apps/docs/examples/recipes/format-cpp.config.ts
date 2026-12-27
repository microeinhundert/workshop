import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Every C, C++ and Objective-C file the agent edits is formatted in the project's own style, right after the edit.
 */
export default defineConfig({
  policies: [
    {
      id: 'format',
      options: {
        formatters: [
          {
            preset: 'clang-format',
          },
        ],
      },
      use: 'format-on-edit',
    },
  ],
});
