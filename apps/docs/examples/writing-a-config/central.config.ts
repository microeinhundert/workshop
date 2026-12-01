import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A central configuration every repository of a team extends: every edit of a lockfile is refused, and work is
 * committed and pushed before an agent stops.
 */
export default defineConfig({
  policies: [
    {
      id: 'lockfiles',
      options: {
        paths: ['**/package-lock.json', '**/pnpm-lock.yaml'],
      },
      use: 'protected-paths',
    },
    {
      id: 'work-saved',
      use: 'work-saved',
    },
  ],
});
