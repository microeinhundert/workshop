// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

/**
 * `@microeinhundert/release-kit`: the library a Project's `release.config.ts` imports, `defineConfig` and the
 * configuration's types, each named once. Everything else release-kit does is its command line.
 */
export { defineConfig } from '#src/features/config/model/define-config.ts';

export type { Lane, LaneSource, ReleaseConfig, ReleaseConfigInput, Target } from '#src/features/config/model/release-config.ts';

export type { ReleaseFile } from '#src/features/config/model/release-files.ts';
