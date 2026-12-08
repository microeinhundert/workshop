import { configModule as kitConfigModule } from '@microeinhundert/kit-foundation';

import { ReleaseConfigSchema } from '#src/features/config/model/release-config.ts';
import { RELEASE_KIT_TOOL } from '#src/features/config/model/release-kit-tool.ts';

/**
 * The release configuration a file holds: the default export of its `release.config.ts`, which Node imports with its
 * types stripped (kit-foundation's `configModule`, shared with the other kits), decoded as a release configuration, refusing
 * unknown keys.
 */
export const configModule = kitConfigModule(RELEASE_KIT_TOOL, ReleaseConfigSchema);
