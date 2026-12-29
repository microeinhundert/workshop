// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';

/**
 * Types a Project's release configuration where it is written: `export default defineConfig({ name, targets, lanes,
 * verify })` in its `release.config.ts`. The editor completes the fields and the type check refuses a wrong shape
 * before release-kit loads the file, which decodes it again.
 */
export const defineConfig = (config: ReleaseConfigInput): ReleaseConfigInput => {
  return config;
};
