import { branchSwitchRule } from '#src/features/agents/lib/branch-switch-policy.ts';
import { readonlyAgentRule } from '#src/features/agents/lib/readonly-agent-policy.ts';
import { forgeGuardRule } from '#src/features/forge/lib/forge-guard-policy.ts';
import { branchNameRule } from '#src/features/git/lib/branch-name-policy.ts';
import { commitSubjectRule } from '#src/features/git/lib/commit-subject-policy.ts';
import { mergeMethodRule } from '#src/features/git/lib/merge-method-policy.ts';
import { pushTargetRule } from '#src/features/git/lib/push-target-policy.ts';
import { stashSafetyRule } from '#src/features/git/lib/stash-safety-policy.ts';
import { HAND_OFF_RULES } from '#src/features/hand-off/lib/hand-off-rules.ts';

/**
 * The rules of the git, agent and forge guards by constructor, and of the hand-off checks (`handOff`), the one chunk
 * `guard-constructors.ts` and `hand-off-constructors.ts` load on demand, so a hook call of a configuration without
 * these Policies never loads their code; one chunk rather than two keeps the code they share with the hook path in one
 * shared chunk of the bundle.
 */
export const GUARD_RULES = {
  branchName: branchNameRule,
  branchSwitch: branchSwitchRule,
  commitSubject: commitSubjectRule,
  forgeGuard: forgeGuardRule,
  handOff: HAND_OFF_RULES,
  mergeMethod: mergeMethodRule,
  pushTarget: pushTargetRule,
  readonlyAgents: readonlyAgentRule,
  stashSafety: stashSafetyRule,
};

/**
 * The rule builders of the guards.
 */
export type GuardRules = typeof GUARD_RULES;
