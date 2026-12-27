import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  github: {
    latest: true,
  },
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
    {
      files: [
        {
          buildScript: 'schema',
          file: 'dist/schema.json',
          name: 'widgets.schema.json',
        },
      ],
      kind: 'files',
      workspace: '@acme/widgets',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
