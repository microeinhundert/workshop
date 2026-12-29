import { defineConfig, GIT_SAFETY } from '@microeinhundert/harness-kit';

export default defineConfig({
  permissions: {
    deny: [...GIT_SAFETY],
  },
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
