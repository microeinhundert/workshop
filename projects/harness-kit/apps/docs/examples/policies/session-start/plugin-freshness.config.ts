import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'plugin-freshness',
      options: {
        plugins: ['review'],
      },
      use: 'plugin-freshness',
    },
  ],
});
