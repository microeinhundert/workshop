import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: {
      approval: false,
      source: 'release',
    },
  },
  name: 'widgets-themes',
  targets: [
    {
      files: [
        {
          buildScript: 'build',
          name: 'widgets-themes-{version}.tar.gz',
          pack: ['dist/themes', 'LICENSE'],
        },
      ],
      kind: 'files',
      workspace: '@acme/widgets-themes',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
