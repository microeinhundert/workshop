import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  extend: './node_modules/@acme/harness/central.config.mjs',
  policies: [
    {
      id: 'work-saved',
      options: {
        require: ['committed'],
      },
      use: 'work-saved',
    },
  ],
});
