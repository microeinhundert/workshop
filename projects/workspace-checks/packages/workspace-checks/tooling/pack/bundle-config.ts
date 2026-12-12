import { bundledSources as bundledSourcesOf } from '@microeinhundert/bundle-freshness/shared/lib/source-hashes.ts';
import type { BundleConfig } from '@microeinhundert/bundle-freshness/shared/model/bundle-config.ts';

/**
 * What `npm run build` bundles of the package itself, relative to the package: its sources, the configuration of the
 * build, the program its declarations are emitted from and the manifest.
 */
export const OWN_SOURCES: readonly string[] = ['src', 'vite.config.ts', 'tsconfig.declarations.json', 'package.json'];

/**
 * What the freshness guard (`@microeinhundert/bundle-freshness`) is told of the kit's bundle: the workspace packages
 * the build bundles into the kit, by name (the devDependencies `src/` imports, which `vp pack` bundles since they are
 * not dependencies), the bundle's entry, which the bundled-bin tests run, and what to do about a bundle that is missing
 * or built from other sources.
 */
export const BUNDLE: BundleConfig = {
  buildAdvice: 'and the bundled-bin tests run the bundle, so run `npm run build` in projects/workspace-checks/packages/workspace-checks first (`npm run test` and turbo build it before the tests).',
  bundledWorkspaces: ['@microeinhundert/effect-kit', '@microeinhundert/kit-foundation', '@microeinhundert/workspaces'],
  entry: 'dist/cli.mjs',
  noBuildVariable: 'WORKSPACE_CHECKS_TEST_NO_BUILD',
  ownSources: OWN_SOURCES,
};

/**
 * What `npm run build` bundles, relative to the package at `root`: {@link OWN_SOURCES}, then the `src/` of each
 * workspace package it bundles; fails when one is not among the repository's workspaces.
 */
export const bundledSources = (root: string) => {
  return bundledSourcesOf(root, BUNDLE);
};
