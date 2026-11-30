import { BRANCH_SWITCH_CONSTRUCTOR } from '#src/features/agents/lib/branch-switch-policy.ts';
import { READONLY_AGENTS_CONSTRUCTOR } from '#src/features/agents/lib/readonly-agent-policy.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { FORGE_GUARD_CONSTRUCTOR } from '#src/features/forge/lib/forge-guard-policy.ts';
import { BRANCH_NAME_CONSTRUCTOR } from '#src/features/git/lib/branch-name-policy.ts';
import { COMMIT_SUBJECT_CONSTRUCTOR } from '#src/features/git/lib/commit-subject-policy.ts';
import { MERGE_METHOD_CONSTRUCTOR } from '#src/features/git/lib/merge-method-policy.ts';
import { PUSH_TARGET_CONSTRUCTOR } from '#src/features/git/lib/push-target-policy.ts';
import { STASH_SAFETY_CONSTRUCTOR } from '#src/features/git/lib/stash-safety-policy.ts';
import { KEEP_AWAKE_CONSTRUCTOR } from '#src/features/power/lib/keep-awake-constructor.ts';

/**
 * The Policy constructors a configuration entry's `use` can name. Each built-in Policy adds its constructor here.
 */
export const BUILT_IN_CONSTRUCTORS: readonly PolicyConstructor[] = [
  KEEP_AWAKE_CONSTRUCTOR,
  BRANCH_NAME_CONSTRUCTOR,
  PUSH_TARGET_CONSTRUCTOR,
  STASH_SAFETY_CONSTRUCTOR,
  COMMIT_SUBJECT_CONSTRUCTOR,
  MERGE_METHOD_CONSTRUCTOR,
  READONLY_AGENTS_CONSTRUCTOR,
  BRANCH_SWITCH_CONSTRUCTOR,
  FORGE_GUARD_CONSTRUCTOR,
];
