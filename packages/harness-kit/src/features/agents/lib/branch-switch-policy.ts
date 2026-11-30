import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Function, Match, Option } from 'effect';

import { type BranchSwitchOptions, BranchSwitchOptionsSchema, readCheckout } from '#src/features/agents/model/branch-switch.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { bashRule, onLiveGit, refusal } from '#src/features/git/lib/bash-guard.ts';
import { folderLocation } from '#src/features/git/lib/command-start.ts';
import { namesCommit, readLines } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { type GitCommand, gitCommands, type GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * Whether a word names a commit, or a branch of a remote only, where the checkout runs.
 */
const namesRef = Effect.fnUntraced(function* (location: GitLocation, word: string) {
  const commit = yield* namesCommit(location, word);
  const remote = yield* readLines(location, ['for-each-ref', '--format=%(refname)', `refs/remotes/*/${word}`]);

  return commit || Option.exists(remote, Array.isReadonlyArrayNonEmpty);
});

/**
 * Whether a git command switches the checkout's branch: any `git switch`, and a `git checkout` that moves `HEAD` or
 * whose one word names a branch, a tag or a commit where it runs.
 */
const switchesBranch = (command: GitCommand, start: Location) => {
  return Match.value(Option.getOrElse(command.invocation.subcommand, Function.constant(''))).pipe(
    Match.when('switch', Function.constant(Effect.succeed(true))),
    Match.when('checkout', () => {
      const reading = readCheckout(command.invocation.args);

      const location = Option.getOrElse(command.location, () => {
        return folderLocation(start.cwd);
      });

      return Option.match(reading.lookUp, {
        onNone: () => {
          return Effect.succeed(reading.switches);
        },
        onSome: (word) => {
          return namesRef(location, word);
        },
      });
    }),
    Match.orElse(Function.constant(Effect.succeed(false))),
  );
};

/**
 * Whether the guard judges a call: every call, a subagent's only (one that carries `agent_id`), or none.
 */
const judgesCall = (options: BranchSwitchOptions, call: BashCall) => {
  return Match.value(options.forbid).pipe(
    Match.when('all', Function.constTrue),
    Match.when('none', Function.constFalse),
    Match.when('subagents', () => {
      return Option.isSome(call.agentId);
    }),
    Match.exhaustive,
  );
};

/**
 * The Decision of `branch-switch` for a Bash call: the first git command that switches the branch.
 */
const branchSwitchDecision = (options: BranchSwitchOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    if (!judgesCall(options, call)) {
      return Option.none();
    }

    const switching = yield* Effect.findFirst(gitCommands(call.command, start), (command) => {
      return switchesBranch(command, start);
    });

    const agent = Option.getOrElse(call.agentType, Function.constant('this'));

    return Option.flatMap(switching, (command) => {
      return refusal(
        `Blocked: git ${Option.getOrElse(command.invocation.subcommand, Function.constant('checkout'))} from the ${agent} agent switches the branch of the checkout the session shares.`,
        'Work in a worktree of your own instead: use EnterWorktree, or have the agent spawned with isolation: "worktree".',
      );
    });
  });
};

/**
 * The rule of `branch-switch` for the given options, on the git reads of its context.
 */
export const branchSwitchRule = (options: BranchSwitchOptions) => {
  return bashRule(['PreToolUse'], branchSwitchDecision(options));
};

/**
 * `branch-switch` (P6): refuses `git switch` and a `git checkout` of a branch, tag or commit from subagents (`forbid`:
 * `subagents`, `all` or `none`), which would switch the checkout every agent of the session shares.
 */
export const BRANCH_SWITCH_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: (options) => {
    return onLiveGit(branchSwitchRule(options));
  },
  name: PolicyConstructorNameSchema.make('branch-switch'),
  options: BranchSwitchOptionsSchema,
  timeout: Duration.seconds(5),
});
