import { Duration, Effect } from 'effect';

import { BranchSwitchOptionsSchema } from '#src/features/agents/model/branch-switch.ts';
import { ReadonlyAgentOptionsSchema } from '#src/features/agents/model/readonly-agents.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { type ConstructedEntry, type ConstructorServices, policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { ForgeGuardOptionsSchema } from '#src/features/forge/model/forge-guard.ts';
import type { GitReads } from '#src/features/git/api/git-reads.ts';
import { type BashRule, onLiveGit } from '#src/features/git/lib/bash-guard.ts';
import type { GuardRules } from '#src/features/git/lib/guard-rules.ts';
import { BranchNameOptionsSchema } from '#src/features/git/model/branch-name.ts';
import { CommitSubjectOptionsSchema } from '#src/features/git/model/commit-subject.ts';
import { MergeMethodOptionsSchema } from '#src/features/git/model/merge-method.ts';
import { PushTargetOptionsSchema } from '#src/features/git/model/push-target.ts';
import { StashSafetyOptionsSchema } from '#src/features/git/model/stash-safety.ts';
import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * The rules of the guards, loaded on the first call a configured guard judges.
 */
const guardRules = loadChunk(() => {
  return import('#src/features/git/lib/guard-rules.ts');
});

/**
 * A guard's rule for the given events whose code loads with its first call: the events and the tools (`Bash` unless
 * given) are known when the configuration loads, the rule's code only once a call needs it, built from the options and
 * the entry (whose id a stop check keys its marker by). Its git reads run on the constructor's process spawner. The
 * hand-off checks (`hand-off-constructors.ts`) are built on it too, so their rules load in the same chunk.
 */
export const lazyGuard = <Options>(events: readonly HookEvent[], build: (rules: GuardRules, options: Options, entry: ConstructedEntry) => Pick<BashRule<ConstructorServices | GitReads | PolicyServices>, 'run'>, tools: readonly string[] = ['Bash']) => {
  return (options: Options, entry: ConstructedEntry): PolicyRule => {
    return onLiveGit({
      events,
      run: (input) => {
        return Effect.flatMap(guardRules, ({ GUARD_RULES }) => {
          return build(GUARD_RULES, options, entry).run(input);
        });
      },
      tools,
    });
  };
};

/**
 * `branch-name` (P5): refuses a commit on a shared branch (`protectedBranches`) unless a merge is in progress or the
 * same line opened a branch first, and the first commit on a branch whose name is not `<task type>/<issue key>-<slug>`.
 */
export const BRANCH_NAME_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: lazyGuard(['PreToolUse'], (rules, options) => {
    return rules.branchName(options);
  }),
  name: PolicyConstructorNameSchema.make('branch-name'),
  options: BranchNameOptionsSchema,
  timeout: Duration.seconds(5),
});

/**
 * `push-target` (P5): refuses a push to a shared branch (`protectedBranches`), directly, through the branch's upstream
 * or through `push.default=upstream`; a push whose branch depends on a folder it cannot place; and a push to a branch
 * that carries an open pull request's issue key without being its head. A dry run passes.
 */
export const PUSH_TARGET_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: lazyGuard(['PreToolUse'], (rules, options) => {
    return rules.pushTarget(options);
  }),
  name: PolicyConstructorNameSchema.make('push-target'),
  options: PushTargetOptionsSchema,
  timeout: Duration.seconds(10),
});

/**
 * `stash-safety` (P5): refuses the stash subcommands that drop entries (`pop`, `drop`, `clear`, `branch`), naming the
 * first written, the entries the shared stack holds and who shares it, and prescribing `git stash apply`.
 */
export const STASH_SAFETY_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: lazyGuard(['PreToolUse'], (rules, options) => {
    return rules.stashSafety(options);
  }),
  name: PolicyConstructorNameSchema.make('stash-safety'),
  options: StashSafetyOptionsSchema,
  timeout: Duration.seconds(5),
});

/**
 * `commit-subject` (P5): after a Bash call commits, objects to a subject that repeats an earlier commit of the branch
 * or only restates the branch's issue identifier, asking for `git commit --amend`. Fix-ups and merge commits pass.
 */
export const COMMIT_SUBJECT_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  make: lazyGuard(['PostToolUse'], (rules, options) => {
    return rules.commitSubject(options);
  }),
  name: PolicyConstructorNameSchema.make('commit-subject'),
  options: CommitSubjectOptionsSchema,
  timeout: Duration.seconds(5),
});

/**
 * `merge-method` (P5): refuses a `git merge` or `gh pr merge` whose method a rule forbids onto its target, such as a
 * squash onto `staging`; a `gh pr merge` whose base the forge cannot tell is refused too.
 */
export const MERGE_METHOD_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: lazyGuard(['PreToolUse'], (rules, options) => {
    return rules.mergeMethod(options);
  }),
  name: PolicyConstructorNameSchema.make('merge-method'),
  options: MergeMethodOptionsSchema,
  timeout: Duration.seconds(10),
});

/**
 * `readonly-agents` (P6): an agent that only reads (`agentTypes`) may not stage, commit or push (`git`) or write to
 * the forge (`forgeWrites`); every other agent and the main session are left alone.
 */
export const READONLY_AGENTS_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: lazyGuard(['PreToolUse'], (rules, options) => {
    return rules.readonlyAgents(options);
  }),
  name: PolicyConstructorNameSchema.make('readonly-agents'),
  options: ReadonlyAgentOptionsSchema,
  timeout: Duration.seconds(5),
});

/**
 * `branch-switch` (P6): refuses `git switch` and a `git checkout` of a branch, tag or commit from subagents (`forbid`:
 * `subagents`, `all` or `none`), which would switch the checkout every agent of the session shares.
 */
export const BRANCH_SWITCH_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: lazyGuard(['PreToolUse'], (rules, options) => {
    return rules.branchSwitch(options);
  }),
  name: PolicyConstructorNameSchema.make('branch-switch'),
  options: BranchSwitchOptionsSchema,
  timeout: Duration.seconds(5),
});

/**
 * `forge-guard` (P8): refuses a command that merges or approves a pull request, as the forge's `classify_command`
 * reads it, and one whose effect it cannot read; an entry's `stack` keeps it to one stack, such as a GitOps repository.
 */
export const FORGE_GUARD_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: lazyGuard(['PreToolUse'], (rules, options) => {
    return rules.forgeGuard(options);
  }),
  name: PolicyConstructorNameSchema.make('forge-guard'),
  options: ForgeGuardOptionsSchema,
  timeout: Duration.seconds(5),
});
