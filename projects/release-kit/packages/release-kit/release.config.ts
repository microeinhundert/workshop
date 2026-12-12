import { defineConfig } from '@microeinhundert/release-kit';

import { BUNDLED_PACKAGES } from '#tooling/bundled-packages.ts';

/**
 * release-kit releases itself: one npm target, staged on npm and approved with two-factor authentication. A stable
 * version goes to `prod`, under `latest`; a prerelease train (`prerelease: 'next'`) goes to `next`, under `next`.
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
  name: 'release-kit',
  targets: [
    {
      bundles: BUNDLED_PACKAGES,
      kind: 'npm',
      tag: 'release-kit@{version}',
      workspace: '@microeinhundert/release-kit',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
