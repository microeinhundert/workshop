import { BRANCH_SWITCH_CONSTRUCTOR } from '#src/features/agents/lib/branch-switch-policy.ts';
import { READONLY_AGENTS_CONSTRUCTOR } from '#src/features/agents/lib/readonly-agent-policy.ts';
import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-session-start.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { FORGE_GUARD_CONSTRUCTOR } from '#src/features/forge/lib/forge-guard-policy.ts';
import { BRANCH_NAME_CONSTRUCTOR } from '#src/features/git/lib/branch-name-policy.ts';
import { COMMIT_SUBJECT_CONSTRUCTOR } from '#src/features/git/lib/commit-subject-policy.ts';
import { MERGE_METHOD_CONSTRUCTOR } from '#src/features/git/lib/merge-method-policy.ts';
import { PUSH_TARGET_CONSTRUCTOR } from '#src/features/git/lib/push-target-policy.ts';
import { STASH_SAFETY_CONSTRUCTOR } from '#src/features/git/lib/stash-safety-policy.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';
import { HOOK_BYPASS } from '#src/features/protection/lib/hook-bypass-policy.ts';
import { SELF_PROTECTION } from '#src/features/protection/lib/self-protection-policy.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here.
 */
export const BUILT_IN_CONSTRUCTORS: readonly PolicyConstructor[] = [
  KEEP_AWAKE_CONSTRUCTOR,
  SELF_PROTECTION,
  HOOK_BYPASS,
  CODEGRAPH_CONSTRUCTOR,
  WORKSPACE_LINKS_CONSTRUCTOR,
  WORKTREE_HEALTH_CONSTRUCTOR,
  BRANCH_NAME_CONSTRUCTOR,
  PUSH_TARGET_CONSTRUCTOR,
  STASH_SAFETY_CONSTRUCTOR,
  COMMIT_SUBJECT_CONSTRUCTOR,
  MERGE_METHOD_CONSTRUCTOR,
  READONLY_AGENTS_CONSTRUCTOR,
  BRANCH_SWITCH_CONSTRUCTOR,
  FORGE_GUARD_CONSTRUCTOR,
];
