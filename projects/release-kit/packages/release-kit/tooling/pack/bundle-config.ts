import type { BundleConfig } from '@microeinhundert/bundle-freshness/shared/model/bundle-config.ts';

import { BUNDLED_PACKAGES } from '#tooling/bundled-packages.ts';

/**
 * What `npm run build` bundles of the package itself, relative to the package: its sources, the configuration of the
 * build, the program its declarations are emitted from and the manifest.
 */
export const OWN_SOURCES: readonly string[] = ['src', 'vite.config.ts', 'tsconfig.declarations.json', 'package.json'];

/**
 * What the freshness guard (`@microeinhundert/bundle-freshness`) is told of the kit's bundle: the workspace packages
 * the build bundles into the kit (`BUNDLED_PACKAGES`), the bundle's entry and what to do about a bundle that is missing
 * or built from other sources.
 */
export const BUNDLE: BundleConfig = {
  buildAdvice: 'so run `npm run build` in projects/release-kit/packages/release-kit (`npm run test` and turbo build it before the tests).',
  bundledWorkspaces: BUNDLED_PACKAGES,
  entry: 'dist/cli.mjs',
  noBuildVariable: 'RELEASE_KIT_TEST_NO_BUILD',
  ownSources: OWN_SOURCES,
};
