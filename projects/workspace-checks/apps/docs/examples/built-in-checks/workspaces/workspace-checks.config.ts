import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    { id: 'location', use: 'location' },
    { id: 'nesting', use: 'nesting' },
    { id: 'name', use: 'name' },
    { id: 'dependency', use: 'dependency' },
    { id: 'entry-module', use: 'entry-module' },
  ],
  layout: {
    projects: {
      folder: 'projects',
      globs: ['apps/*', 'packages/*'],
    },
    shared: ['packages/*'],
  },
  naming: {
    scope: '@acme/',
  },
});
