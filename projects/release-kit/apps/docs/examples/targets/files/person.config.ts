import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: {
      approval: false,
      source: 'release',
    },
  },
  name: 'widgets-app',
  targets: [
    {
      files: [
        {
          buildScript: 'manual',
          file: 'dist/manual.pdf',
          name: 'widgets-app-{version}-manual.pdf',
        },
        {
          builder: 'person',
          name: 'widgets-app-{version}-macos-arm64.tar.gz',
          pack: ['dist/Widgets.app'],
        },
      ],
      kind: 'files',
      workspace: '@acme/widgets-app',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
