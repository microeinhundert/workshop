import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    next: {
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  name: 'widgets',
  prerelease: 'next',
  targets: [
    {
      kind: 'npm',
      workspace: '@acme/widgets',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
