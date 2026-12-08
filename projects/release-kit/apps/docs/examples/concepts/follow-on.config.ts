import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: {
      approval: true,
      source: 'release',
    },
  },
  name: 'widgets-cli',
  targets: [
    {
      follows: ['@acme/widgets'],
      kind: 'npm',
      workspace: '@acme/widgets-cli',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
