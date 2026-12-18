import { defineConfig, GIT_SAFETY } from '@microeinhundert/harness-kit';

/**
 * A central configuration every repository of a team extends: git commands that lose work and every edit of a lockfile
 * are denied, and work is committed and pushed before an agent stops.
 */
export default defineConfig({
  permissions: {
    deny: [...GIT_SAFETY, 'Edit(/package-lock.json)', 'Edit(/pnpm-lock.yaml)'],
  },
  policies: [
    {
      id: 'work-saved',
      use: 'work-saved',
    },
  ],
});
