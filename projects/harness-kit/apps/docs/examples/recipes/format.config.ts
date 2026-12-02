import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Every file the agent edits is formatted with the project's own Prettier, right after the edit.
 */
export default defineConfig({
  policies: [
    {
      id: 'format',
      options: {
        formatters: [
          {
            preset: 'prettier',
          },
        ],
      },
      use: 'format-on-edit',
    },
  ],
});
