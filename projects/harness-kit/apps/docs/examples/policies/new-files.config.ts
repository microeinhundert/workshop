import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Migrations named with a current timestamp: a new file below `db/migrate/` whose name starts with a timestamp that is
 * no real UTC time, or lies more than 15 minutes from the clock, is refused.
 */
export default defineConfig({
  policies: [
    {
      id: 'migrations',
      options: {
        glob: 'db/migrate/*.rb',
        hint: 'Generate it with bin/rails generate migration <name>.',
        nameRegex: '^(\\d{14})_',
      },
      use: 'new-file',
    },
  ],
});
