import { configModule as kitConfigModule } from '@microeinhundert/kit-foundation';

import { HarnessConfigSchema } from '#src/features/config/model/harness-config.ts';
import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';

/**
 * The harness configuration a file holds: the JSON of a `.json` file, the default export of any other, which Node
 * imports as a module (`harness.config.ts` through type stripping), decoded as a harness configuration, refusing unknown
 * keys.
 */
export const configModule = kitConfigModule(HARNESS_KIT_TOOL, HarnessConfigSchema);
