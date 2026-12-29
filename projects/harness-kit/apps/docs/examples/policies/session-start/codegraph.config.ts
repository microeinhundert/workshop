import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'codegraph',
      use: 'codegraph',
    },
  ],
});
