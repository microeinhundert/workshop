import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'keep-awake',
      use: 'keep-awake',
    },
  ],
});
