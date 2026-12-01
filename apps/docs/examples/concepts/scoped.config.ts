import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Entries scoped to a part of a monorepo: the Ruby formatter runs only where a folder holds a `Gemfile` (the `ruby`
 * stack), and the migration guard only below a folder that holds `bin/rails`.
 */
export default defineConfig({
  policies: [
    {
      id: 'format-ruby',
      options: {
        formatters: [
          {
            preset: 'standardrb',
          },
        ],
      },
      stack: 'ruby',
      use: 'format-on-edit',
    },
    {
      id: 'migrations',
      options: {
        glob: 'db/migrate/*.rb',
        nameRegex: '^(\\d{14})_',
      },
      use: 'new-file',
      whenFile: 'bin/rails',
    },
  ],
});
