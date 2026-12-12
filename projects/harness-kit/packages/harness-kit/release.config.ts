import { defineConfig } from '@microeinhundert/release-kit';

import { BUNDLED_PACKAGES } from '#tooling/bundled-packages.ts';

/**
 * harness-kit is released by release-kit (ADR 0028): one npm target, staged on npm and approved with two-factor
 * authentication, tagged `harness-kit@<version>` as every release before it was, and packed with the README written for
 * npm. A stable version goes to `prod`, under `latest`; a prerelease train (`prerelease: 'next'`) goes to `next`, under
 * `next`. A change to the tests, the contributors' docs, the agent instructions or the repository's README never
 * reaches the tarball, so it needs no changeset (`ignore`).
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
  name: 'harness-kit',
  targets: [
    {
      bundles: BUNDLED_PACKAGES,
      ignore: ['tests/**', 'docs/**', 'AGENTS.md', 'CLAUDE.md', 'README.md'],
      kind: 'npm',
      readme: 'tooling/pack/npm-readme.md',
      tag: 'harness-kit@{version}',
      workspace: '@microeinhundert/harness-kit',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
