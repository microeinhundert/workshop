// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { configFlag } from '@microeinhundert/kit-foundation';

import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';

/**
 * `--config <path>`: the harness configuration every subcommand uses, instead of `harness.config.ts` or
 * `harness.config.json` at the repository root. A plugin's hooks pass `${CLAUDE_PLUGIN_ROOT}/harness.config.ts`.
 */
export const ConfigFlag = configFlag(HARNESS_KIT_TOOL);
