import { defineConfig } from '@microeinhundert/harness-kit';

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
