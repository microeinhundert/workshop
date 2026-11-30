import { branchSwitchRule } from '#src/features/agents/lib/branch-switch-policy.ts';
import { readonlyAgentRule } from '#src/features/agents/lib/readonly-agent-policy.ts';
import { forgeGuardRule } from '#src/features/forge/lib/forge-guard-policy.ts';
import { branchNameRule } from '#src/features/git/lib/branch-name-policy.ts';
import { commitSubjectRule } from '#src/features/git/lib/commit-subject-policy.ts';
import { mergeMethodRule } from '#src/features/git/lib/merge-method-policy.ts';
import { pushTargetRule } from '#src/features/git/lib/push-target-policy.ts';
import { stashSafetyRule } from '#src/features/git/lib/stash-safety-policy.ts';

/**
 * The rules of the git, agent and forge guards by constructor, the chunk `guard-constructors.ts` loads on demand, so a
 * hook call of a configuration without these guards never loads their command reading.
 */
export const GUARD_RULES = {
  branchName: branchNameRule,
  branchSwitch: branchSwitchRule,
  commitSubject: commitSubjectRule,
  forgeGuard: forgeGuardRule,
  mergeMethod: mergeMethodRule,
  pushTarget: pushTargetRule,
  readonlyAgents: readonlyAgentRule,
  stashSafety: stashSafetyRule,
};

/**
 * The rule builders of the guards.
 */
export type GuardRules = typeof GUARD_RULES;
