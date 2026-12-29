import { defineConfig } from '@microeinhundert/harness-kit';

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
