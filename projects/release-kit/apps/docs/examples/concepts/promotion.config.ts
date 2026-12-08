import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: {
      after: 'staging',
      approval: true,
      source: 'release',
    },
    staging: {
      approval: true,
      source: 'release',
    },
  },
  name: 'widgets',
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
