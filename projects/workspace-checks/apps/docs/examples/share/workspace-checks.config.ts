import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    {
      id: 'broken-link',
      options: {
        skip: ['CHANGELOG.md'],
      },
      use: 'broken-link',
    },
    { id: 'nesting', use: 'nesting' },
  ],
  extend: './node_modules/@acme/workspace-checks-config/workspace-checks.config.json',
});
