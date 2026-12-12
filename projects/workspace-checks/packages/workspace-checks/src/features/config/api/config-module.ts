import { configModule } from '@microeinhundert/kit-foundation';

import { WorkspaceChecksConfigSchema } from '#src/features/config/model/workspace-checks-config.ts';
import { WORKSPACE_CHECKS_TOOL } from '#src/features/config/model/workspace-checks-tool.ts';

/**
 * The workspace-checks configuration a file holds: the JSON of a `.json` file, the default export of any other, which
 * Node imports as a module (`workspace-checks.config.ts` through type stripping), decoded, refusing unknown keys.
 */
export const workspaceChecksConfigModule = configModule(WORKSPACE_CHECKS_TOOL, WorkspaceChecksConfigSchema);
