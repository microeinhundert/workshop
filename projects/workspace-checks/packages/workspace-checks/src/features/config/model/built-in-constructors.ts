// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { MCP_PARITY_CONSTRUCTOR } from '#src/features/agents/lib/mcp-parity.ts';
import type { CheckConstructor } from '#src/features/config/model/check-constructor.ts';
import { UNUSED_EXPORTS_CONSTRUCTOR } from '#src/features/exports/lib/unused-exports-constructor.ts';
import { BROKEN_LINK_CONSTRUCTOR } from '#src/features/structure/lib/broken-link-constructor.ts';
import { MENTION_CONSTRUCTOR, REPOSITORY_NAME_CONSTRUCTOR, RETIRED_NAME_CONSTRUCTOR } from '#src/features/structure/lib/name-constructors.ts';
import { PROJECT_FILES_CONSTRUCTOR } from '#src/features/structure/lib/project-files-constructor.ts';
import { DEPENDENCY_CONSTRUCTOR, ENTRY_MODULE_CONSTRUCTOR, LOCATION_CONSTRUCTOR, NAME_CONSTRUCTOR, NESTING_CONSTRUCTOR } from '#src/features/structure/lib/workspace-constructors.ts';
import { VITE_PLUS_PINS_CONSTRUCTOR } from '#src/features/vite-plus/lib/vite-plus-pins-constructor.ts';

/**
 * The package's own Check constructors, which an entry's `use` names.
 */
export const BUILT_IN_CONSTRUCTORS = [
  LOCATION_CONSTRUCTOR,
  NESTING_CONSTRUCTOR,
  NAME_CONSTRUCTOR,
  ENTRY_MODULE_CONSTRUCTOR,
  DEPENDENCY_CONSTRUCTOR,
  MENTION_CONSTRUCTOR,
  RETIRED_NAME_CONSTRUCTOR,
  REPOSITORY_NAME_CONSTRUCTOR,
  PROJECT_FILES_CONSTRUCTOR,
  BROKEN_LINK_CONSTRUCTOR,
  MCP_PARITY_CONSTRUCTOR,
  VITE_PLUS_PINS_CONSTRUCTOR,
  UNUSED_EXPORTS_CONSTRUCTOR,
] as const satisfies readonly CheckConstructor[];
