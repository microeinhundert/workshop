// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import type { BuiltInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { FORMAT_ON_EDIT } from '#src/features/format/lib/format-on-edit-constructor.ts';
import { EXTERNAL_POLICY_CONSTRUCTOR } from '#src/features/hook/lib/external-policy-constructor.ts';
import { LINT_ON_STOP } from '#src/features/lint/lib/lint-on-stop-constructor.ts';
import { NEW_FILE } from '#src/features/paths/lib/new-file-constructor.ts';
import { PLUGIN_FRESHNESS_CONSTRUCTOR } from '#src/features/plugins/lib/plugin-freshness-constructor.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { PULL_REQUEST_CONSTRUCTOR } from '#src/features/pull-request/lib/pull-request-constructor.ts';
import { REFERENCES_CONSTRUCTOR } from '#src/features/references/lib/references-constructor.ts';
import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-constructor.ts';
import { SHELL_EDITS_CONSTRUCTOR } from '#src/features/shell-edits/lib/shell-edits-constructor.ts';
import { STATUS_SYNC_CONSTRUCTOR } from '#src/features/status-sync/lib/status-sync-constructor.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { TOOLCHAIN_CONSTRUCTOR } from '#src/features/toolchain/lib/toolchain-constructor.ts';
import { TRACKER_FIELDS_CONSTRUCTOR } from '#src/features/tracker-fields/lib/tracker-fields-constructor.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links-constructor.ts';
import { MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR } from '#src/features/worktree/lib/main-checkout-commands-constructor.ts';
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
  CODEGRAPH_CONSTRUCTOR,
  WORKSPACE_LINKS_CONSTRUCTOR,
  WORKTREE_HEALTH_CONSTRUCTOR,
  MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR,
  NEW_FILE,
  TOOLCHAIN_CONSTRUCTOR,
  PLUGIN_FRESHNESS_CONSTRUCTOR,
  RULES_CONSTRUCTOR,
  STOP_COMMAND_CONSTRUCTOR,
  LINT_ON_STOP,
  WORK_SAVED_CONSTRUCTOR,
  PULL_REQUEST_CONSTRUCTOR,
  REFERENCES_CONSTRUCTOR,
  STATUS_SYNC_CONSTRUCTOR,
  TRACKER_FIELDS_CONSTRUCTOR,
  FORMAT_ON_EDIT,
  SHELL_EDITS_CONSTRUCTOR,
] as const satisfies readonly BuiltInConstructor[];
