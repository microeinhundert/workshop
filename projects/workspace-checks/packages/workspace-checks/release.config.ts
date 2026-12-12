import { defineConfig } from '@microeinhundert/release-kit';

import { BUNDLED_PACKAGES } from '#tooling/bundled-packages.ts';

/**
 * workspace-checks is released by release-kit (ADR 0031): one npm target, staged on npm and approved
 * with two-factor authentication, tagged `workspace-checks@<version>`, and packed with the README written for npm. A
 * stable version goes to `prod`, under `latest`; a prerelease train (`prerelease: 'next'`) goes to `next`, under
 * `next`. A change to the tests, the agent instructions or the repository's README never reaches the tarball, so it
 * needs no changeset (`ignore`).
 */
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
  name: 'workspace-checks',
  targets: [
    {
      bundles: BUNDLED_PACKAGES,
      ignore: ['tests/**', 'AGENTS.md', 'CLAUDE.md', 'README.md'],
      kind: 'npm',
      readme: 'tooling/pack/npm-readme.md',
      tag: 'workspace-checks@{version}',
      workspace: '@microeinhundert/workspace-checks',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
