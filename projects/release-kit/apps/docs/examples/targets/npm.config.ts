import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  github: {
    latest: true,
  },
  lanes: {
    beta: {
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  name: 'widgets',
  targets: [
    {
      distTags: {
        beta: 'next',
      },
      ignore: ['tests/**', '**/*.test.ts'],
      kind: 'npm',
      readme: 'README.npm.md',
      secrets: {
        npmToken: 'WIDGETS_NPM_TOKEN',
      },
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
