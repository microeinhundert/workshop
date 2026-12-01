import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * kubectl kept read-only: reading verbs pass, anything that changes the cluster is refused, and every context named
 * `prod-…` is refused outright, reads included.
 */
export default defineConfig({
  policies: [
    {
      id: 'kubectl',
      options: {
        preset: 'kubectl',
        production: ['^prod-'],
      },
      use: 'command-policy',
    },
  ],
});
