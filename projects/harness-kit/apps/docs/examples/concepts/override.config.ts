import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Two ways a person, never the agent, loosens one Policy on purpose: `migrations` lets through what it refuses while
 * the session was started with `ALLOW_OLD_MIGRATIONS=1`, and `seeds` while the user's own allow file names it.
 */
export default defineConfig({
  policies: [
    {
      id: 'migrations',
      options: {
        glob: 'db/migrate/*.rb',
        nameRegex: '^(\\d{14})_',
      },
      override: {
        env: 'ALLOW_OLD_MIGRATIONS',
      },
      use: 'new-file',
    },
    {
      id: 'seeds',
      options: {
        glob: 'db/seeds/*.rb',
        nameRegex: '^(\\d{14})_',
      },
      override: {
        allowFile: '~/.config/harness-kit/allow.txt',
      },
      use: 'new-file',
    },
  ],
});
