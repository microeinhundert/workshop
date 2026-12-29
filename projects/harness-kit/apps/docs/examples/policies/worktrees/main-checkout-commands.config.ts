import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'main-checkout-commands',
      options: {
        paths: 'refuse',
        unknown: 'refuse',
      },
      use: 'main-checkout-commands',
    },
  ],
});
