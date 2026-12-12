// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { COMMAND_POLICY_CONSTRUCTOR } from '#src/features/command/lib/command-policy-constructor.ts';
import type { BuiltInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { FORMAT_ON_EDIT } from '#src/features/format/lib/format-on-edit-constructor.ts';
import {
  BRANCH_NAME_CONSTRUCTOR,
  BRANCH_SWITCH_CONSTRUCTOR,
  COMMIT_SUBJECT_CONSTRUCTOR,
  FORGE_GUARD_CONSTRUCTOR,
  MERGE_METHOD_CONSTRUCTOR,
  PUSH_TARGET_CONSTRUCTOR,
  READONLY_AGENTS_CONSTRUCTOR,
  STAGE_SCOPE_CONSTRUCTOR,
  STASH_SAFETY_CONSTRUCTOR,
} from '#src/features/git/lib/guard-constructors.ts';
import { EXTERNAL_POLICY_CONSTRUCTOR } from '#src/features/hook/lib/external-policy-constructor.ts';
import { ALLOWED_PATHS } from '#src/features/paths/lib/allowed-paths-constructor.ts';
import { GENERATED_PATHS } from '#src/features/paths/lib/generated-paths-constructor.ts';
import { NEW_FILE } from '#src/features/paths/lib/new-file-constructor.ts';
import { PROTECTED_PATHS } from '#src/features/paths/lib/protected-paths-constructor.ts';
import { PLUGIN_FRESHNESS_CONSTRUCTOR } from '#src/features/plugins/lib/plugin-freshness-constructor.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { HOOK_BYPASS } from '#src/features/protection/lib/hook-bypass-constructor.ts';
import { SELF_PROTECTION } from '#src/features/protection/lib/self-protection-constructor.ts';
import { PULL_REQUEST_CONSTRUCTOR } from '#src/features/pull-request/lib/pull-request-constructor.ts';
import { REFERENCES_CONSTRUCTOR } from '#src/features/references/lib/references-constructor.ts';
import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-constructor.ts';
import { STATUS_SYNC_CONSTRUCTOR } from '#src/features/status-sync/lib/status-sync-constructor.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { TOOLCHAIN_CONSTRUCTOR } from '#src/features/toolchain/lib/toolchain-constructor.ts';
import { TRACKER_FIELDS_CONSTRUCTOR } from '#src/features/tracker-fields/lib/tracker-fields-constructor.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links-constructor.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health-constructor.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here, built
 * with `builtInConstructor`, so a hook call loads its descriptor only and its rule on demand
 * (projects/harness-kit/packages/harness-kit/docs/bin.md#a-hook-call-loads-only-what-answering-it-needs). The list
 * keeps each constructor's name and options as types, which `defineConfig` types an entry's `options` by.
 */
export const BUILT_IN_CONSTRUCTORS = [
  EXTERNAL_POLICY_CONSTRUCTOR,
  KEEP_AWAKE_CONSTRUCTOR,
  SELF_PROTECTION,
  HOOK_BYPASS,
  CODEGRAPH_CONSTRUCTOR,
  WORKSPACE_LINKS_CONSTRUCTOR,
  WORKTREE_HEALTH_CONSTRUCTOR,
  BRANCH_NAME_CONSTRUCTOR,
  PUSH_TARGET_CONSTRUCTOR,
  STASH_SAFETY_CONSTRUCTOR,
  STAGE_SCOPE_CONSTRUCTOR,
  COMMIT_SUBJECT_CONSTRUCTOR,
  MERGE_METHOD_CONSTRUCTOR,
  READONLY_AGENTS_CONSTRUCTOR,
  BRANCH_SWITCH_CONSTRUCTOR,
  FORGE_GUARD_CONSTRUCTOR,
  PROTECTED_PATHS,
  GENERATED_PATHS,
  ALLOWED_PATHS,
  NEW_FILE,
  TOOLCHAIN_CONSTRUCTOR,
  PLUGIN_FRESHNESS_CONSTRUCTOR,
  RULES_CONSTRUCTOR,
  STOP_COMMAND_CONSTRUCTOR,
  WORK_SAVED_CONSTRUCTOR,
  PULL_REQUEST_CONSTRUCTOR,
  REFERENCES_CONSTRUCTOR,
  STATUS_SYNC_CONSTRUCTOR,
  TRACKER_FIELDS_CONSTRUCTOR,
  COMMAND_POLICY_CONSTRUCTOR,
  FORMAT_ON_EDIT,
] as const satisfies readonly BuiltInConstructor[];
