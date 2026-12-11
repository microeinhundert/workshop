import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    { id: 'location', use: 'location' },
    { id: 'name', use: 'name' },
    { id: 'dependency', use: 'dependency' },
    { id: 'project-files', use: 'project-files' },
    {
      hint: 'Fix the link, or ask in #docs before skipping a file.',
      id: 'broken-link',
      options: {
        skip: ['CHANGELOG.md'],
      },
      use: 'broken-link',
    },
  ],
  layout: {
    projects: {
      folder: 'projects',
      globs: ['apps/*', 'packages/*'],
    },
    shared: ['apps/*', 'packages/*'],
  },
  naming: {
    scope: '@acme/',
  },
  projectFiles: {
    required: ['README.md'],
  },
});
