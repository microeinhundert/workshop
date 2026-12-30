import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: {
      approval: false,
      source: 'release',
    },
  },
  name: 'widgets-site',
  targets: [
    {
      buildScript: 'build',
      includeDependents: true,
      kind: 'pages',
      outputDirectory: 'dist',
      workspace: '@acme/widgets-site',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
