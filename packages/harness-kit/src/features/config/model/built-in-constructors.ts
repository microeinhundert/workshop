import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-session-start.ts';
import { COMMAND_POLICY_CONSTRUCTOR } from '#src/features/command/lib/command-policy-constructor.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { FORMAT_ON_EDIT } from '#src/features/format/lib/format-on-edit.ts';
import { EXTERNAL_POLICY_CONSTRUCTOR } from '#src/features/hook/lib/external-policy-constructor.ts';
import { ALLOWED_PATHS } from '#src/features/paths/lib/allowed-paths-policy.ts';
import { GENERATED_PATHS } from '#src/features/paths/lib/generated-paths-policy.ts';
import { NEW_FILE } from '#src/features/paths/lib/new-file-policy.ts';
import { PROTECTED_PATHS } from '#src/features/paths/lib/protected-paths-policy.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { HOOK_BYPASS } from '#src/features/protection/lib/hook-bypass-policy.ts';
import { SELF_PROTECTION } from '#src/features/protection/lib/self-protection-policy.ts';
import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-sync.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { TOOLCHAIN_CONSTRUCTOR } from '#src/features/toolchain/lib/toolchain-constructor.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here.
 */
export const BUILT_IN_CONSTRUCTORS: readonly PolicyConstructor[] = [
  EXTERNAL_POLICY_CONSTRUCTOR,
  KEEP_AWAKE_CONSTRUCTOR,
  SELF_PROTECTION,
  HOOK_BYPASS,
  CODEGRAPH_CONSTRUCTOR,
  WORKSPACE_LINKS_CONSTRUCTOR,
  WORKTREE_HEALTH_CONSTRUCTOR,
  PROTECTED_PATHS,
  GENERATED_PATHS,
  ALLOWED_PATHS,
  NEW_FILE,
  TOOLCHAIN_CONSTRUCTOR,
  RULES_CONSTRUCTOR,
  STOP_COMMAND_CONSTRUCTOR,
  WORK_SAVED_CONSTRUCTOR,
  COMMAND_POLICY_CONSTRUCTOR,
  FORMAT_ON_EDIT,
];
