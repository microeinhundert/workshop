import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    { id: 'location', use: 'location' },
    { id: 'broken-link', use: 'broken-link' },
  ],
});
