import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'migrations',
      options: {
        glob: 'db/migrate/*.rb',
        nameRegex: '^(\\d{14})_',
      },
      override: {
        allowFile: '~/.config/harness-kit/allow.txt',
        env: 'ALLOW_OLD_MIGRATIONS',
      },
      use: 'new-file',
    },
  ],
});
