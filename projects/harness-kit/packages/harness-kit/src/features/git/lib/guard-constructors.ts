// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Effect, Function } from 'effect';

import { BranchSwitchOptionsSchema } from '#src/features/agents/model/branch-switch.ts';
import { ReadonlyAgentOptionsSchema } from '#src/features/agents/model/readonly-agents.ts';
import { builtInConstructor, type RuleMatchers, type RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import { ForgeGuardOptionsSchema } from '#src/features/forge/model/forge-guard.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import type { BashRule } from '#src/features/git/lib/bash-guard.ts';
import { BranchNameOptionsSchema } from '#src/features/git/model/branch-name.ts';
import { CommitSubjectOptionsSchema } from '#src/features/git/model/commit-subject.ts';
import { MergeMethodOptionsSchema } from '#src/features/git/model/merge-method.ts';
import { PushTargetOptionsSchema } from '#src/features/git/model/push-target.ts';
import { StageScopeOptionsSchema } from '#src/features/git/model/stage-scope.ts';
import { StashSafetyOptionsSchema } from '#src/features/git/model/stash-safety.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';

/**
 * The calls a guard judges before they run: Bash calls about to run.
 */
const BEFORE_BASH: RuleMatchers = {
  events: ['PreToolUse'],
  tools: ['Bash'],
};

/**
 * The calls a guard judges after they ran: Bash calls that ran.
 */
const AFTER_BASH: RuleMatchers = {
  events: ['PostToolUse'],
  tools: ['Bash'],
};

/**
 * A guard's `run` as its constructor gives it: its git reads run git on the constructor's process spawner.
 */
const onLiveGit = (rule: BashRule<ConstructorServices | GitReads | PolicyServices>): RuleRun => {
  return (input) => {
    return rule.run(input).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
  };
};

/**
 * `branch-name` (P5): refuses a commit on a shared branch (`protectedBranches`) unless a merge is in progress or the
 * same line opened a branch first, and the first commit on a branch whose name is not `<task type>/<issue key>-<slug>`.
 */
export const BRANCH_NAME_CONSTRUCTOR = builtInConstructor({
  decide: ({ branchNameRule }, options) => {
    return onLiveGit(branchNameRule(options));
  },
  failMode: 'closed',
  matchers: Function.constant(BEFORE_BASH),
  name: 'branch-name',
  options: BranchNameOptionsSchema,
  rules: () => {
    return import('#src/features/git/lib/branch-name-rule.ts');
  },
  timeout: Duration.seconds(5),
});

/**
 * `push-target` (P5): refuses a push to a shared branch (`protectedBranches`), directly, through the branch's upstream
 * or through `push.default=upstream`; a push whose branch depends on a folder it cannot place; and a push to a branch
 * that carries an open pull request's issue key without being its head. A dry run passes.
 */
export const PUSH_TARGET_CONSTRUCTOR = builtInConstructor({
  decide: ({ pushTargetRule }, options) => {
    return onLiveGit(pushTargetRule(options));
  },
  failMode: 'closed',
  matchers: Function.constant(BEFORE_BASH),
  name: 'push-target',
  options: PushTargetOptionsSchema,
  rules: () => {
    return import('#src/features/git/lib/push-target-rule.ts');
  },
  timeout: Duration.seconds(10),
});

/**
 * `stash-safety` (P5): refuses the stash subcommands that drop entries (`pop`, `drop`, `clear`, `branch`), naming the
 * first written, the entries the shared stack holds and who shares it, and prescribing `git stash apply`.
 */
export const STASH_SAFETY_CONSTRUCTOR = builtInConstructor({
  decide: ({ stashSafetyRule }, options) => {
    return onLiveGit(stashSafetyRule(options));
  },
  failMode: 'closed',
  matchers: Function.constant(BEFORE_BASH),
  name: 'stash-safety',
  options: StashSafetyOptionsSchema,
  rules: () => {
    return import('#src/features/git/lib/stash-safety-rule.ts');
  },
  timeout: Duration.seconds(5),
});

/**
 * `stage-scope`: refuses a broad stage (`git add -A`, `--all`, `-u`, `.`, `:/` or a folder, `git commit -a`) that would
 * include files the session never wrote, as its record of written files shows (edit tools and `shellWrites`), listing
 * them and prescribing `git add <files>`. The same set of files is refused once, so repeating the command confirms it;
 * a session whose record never began is not judged. It fails open: a stage it cannot read is the user's to judge.
 */
export const STAGE_SCOPE_CONSTRUCTOR = builtInConstructor({
  decide: ({ stageScopeRule }, options) => {
    return onLiveGit(stageScopeRule(options));
  },
  failMode: 'open',
  matchers: Function.constant(BEFORE_BASH),
  name: 'stage-scope',
  options: StageScopeOptionsSchema,
  rules: () => {
    return import('#src/features/git/lib/stage-scope-rule.ts');
  },
  timeout: Duration.seconds(15),
});

/**
 * `commit-subject` (P5): after a Bash call commits, objects to a subject that repeats an earlier commit of the branch
 * or only restates the branch's issue identifier, asking for `git commit --amend`. Fix-ups and merge commits pass.
 */
export const COMMIT_SUBJECT_CONSTRUCTOR = builtInConstructor({
  decide: ({ commitSubjectRule }, options) => {
    return onLiveGit(commitSubjectRule(options));
  },
  failMode: 'open',
  matchers: Function.constant(AFTER_BASH),
  name: 'commit-subject',
  options: CommitSubjectOptionsSchema,
  rules: () => {
    return import('#src/features/git/lib/commit-subject-rule.ts');
  },
  timeout: Duration.seconds(5),
});

/**
 * `merge-method` (P5): refuses a `git merge` or `gh pr merge` whose method a rule forbids onto its target, such as a
 * squash onto `staging`; a `gh pr merge` whose base the forge cannot tell is refused too.
 */
export const MERGE_METHOD_CONSTRUCTOR = builtInConstructor({
  decide: ({ mergeMethodRule }, options) => {
    return onLiveGit(mergeMethodRule(options));
  },
  failMode: 'closed',
  matchers: Function.constant(BEFORE_BASH),
  name: 'merge-method',
  options: MergeMethodOptionsSchema,
  rules: () => {
    return import('#src/features/git/lib/merge-method-rule.ts');
  },
  timeout: Duration.seconds(10),
});

/**
 * `readonly-agents` (P6): an agent that only reads (`agentTypes`) may not stage, commit or push (`git`) or write to
 * the forge (`forgeWrites`); every other agent and the main session are left alone.
 */
export const READONLY_AGENTS_CONSTRUCTOR = builtInConstructor({
  decide: ({ readonlyAgentRule }, options) => {
    return onLiveGit(readonlyAgentRule(options));
  },
  failMode: 'closed',
  matchers: Function.constant(BEFORE_BASH),
  name: 'readonly-agents',
  options: ReadonlyAgentOptionsSchema,
  rules: () => {
    return import('#src/features/agents/lib/readonly-agents-rule.ts');
  },
  timeout: Duration.seconds(5),
});

/**
 * `branch-switch` (P6): refuses `git switch` and a `git checkout` of a branch, tag or commit from subagents (`forbid`:
 * `subagents`, `all` or `none`), which would switch the checkout every agent of the session shares.
 */
export const BRANCH_SWITCH_CONSTRUCTOR = builtInConstructor({
  decide: ({ branchSwitchRule }, options) => {
    return onLiveGit(branchSwitchRule(options));
  },
  failMode: 'closed',
  matchers: Function.constant(BEFORE_BASH),
  name: 'branch-switch',
  options: BranchSwitchOptionsSchema,
  rules: () => {
    return import('#src/features/agents/lib/branch-switch-rule.ts');
  },
  timeout: Duration.seconds(5),
});

/**
 * `forge-guard` (P8): refuses a command that merges or approves a pull request, as the forge's `classify_command`
 * reads it, and one whose effect it cannot read; an entry's `stack` keeps it to one stack, such as a GitOps repository.
 */
export const FORGE_GUARD_CONSTRUCTOR = builtInConstructor({
  decide: ({ forgeGuardRule }, options) => {
    return onLiveGit(forgeGuardRule(options));
  },
  failMode: 'closed',
  matchers: Function.constant(BEFORE_BASH),
  name: 'forge-guard',
  options: ForgeGuardOptionsSchema,
  rules: () => {
    return import('#src/features/forge/lib/forge-guard-rule.ts');
  },
  timeout: Duration.seconds(5),
});
