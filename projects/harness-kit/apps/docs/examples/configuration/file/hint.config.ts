import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      hint: 'On {branch}, run bin/rails generate migration <name> and move your code from {path} into the new file.',
      id: 'migrations',
      options: {
        glob: 'db/migrate/*.rb',
        nameRegex: '^(\\d{14})_',
      },
      ruleDoc: 'docs/migrations.md',
      use: 'new-file',
    },
  ],
});
