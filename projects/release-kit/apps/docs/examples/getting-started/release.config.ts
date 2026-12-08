import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: {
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
