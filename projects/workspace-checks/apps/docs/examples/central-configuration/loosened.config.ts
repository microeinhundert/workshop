import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    {
      id: 'broken-link',
      options: {
        skip: ['CHANGELOG.md', 'docs'],
      },
      use: 'broken-link',
    },
  ],
  extend: './node_modules/@acme/workspace-checks-config/workspace-checks.config.json',
});
