import { LookupTable } from '@studio/effect-kit';
import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Function, Match, Option } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { bashRule, onLiveGit, refusal } from '#src/features/git/lib/bash-guard.ts';
import { deployBranchesWith, folderLocation } from '#src/features/git/lib/command-start.ts';
import { commitsSince, currentBranch, firstCommit, hasRemote, namesCommit, toplevel } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { listed } from '#src/features/git/model/branch-conventions.ts';
import { type BranchNameOptions, BranchNameOptionsSchema, exemptBranch, nameFault } from '#src/features/git/model/branch-name.ts';
import { chainedBefore } from '#src/features/git/model/command-chain.ts';
import { type GitCommand, gitCommands, type GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * The options of `git switch` and `git checkout` that create a branch.
 */
const CREATING_OPTIONS = LookupTable.make({
  checkout: ['-b', '-B', '--orphan'],
  switch: ['-c', '-C', '--create', '--force-create', '--orphan'],
});

/**
 * The global options that point a command at another repository than its folder's.
 */
const POINTING_OPTIONS = ['--git-dir', '--work-tree'];

/**
 * Whether a git command creates a branch: `git switch -c`, `git checkout -b` and their kin.
 */
const createsBranch = (command: GitCommand) => {
  const creating = Option.flatMap(command.invocation.subcommand, (subcommand) => {
    return LookupTable.lookup(CREATING_OPTIONS, subcommand);
  });

  return Option.exists(creating, (options) => {
    return Array.some(command.invocation.args, (arg) => {
      return Array.contains<string>(options, arg);
    });
  });
};

/**
 * Whether a git command is pointed at a git dir or work tree of its own.
 */
const pointedElsewhere = (command: GitCommand) => {
  return Array.some(command.invocation.options, ({ name }) => {
    return Array.contains(POINTING_OPTIONS, name);
  });
};

/**
 * A commit as the guard judges it: the call, every git command of its line, the commit and where it lands.
 */
interface CommitContext {
  readonly call: BashCall;
  readonly commands: readonly GitCommand[];
  readonly commit: GitCommand;
  readonly location: GitLocation;
}

/**
 * Whether the command line opens a new branch in the commit's working copy before the commit, in one unbroken `&&`
 * chain, so the commit lands on the new branch rather than the shared one.
 */
const openedBefore = Effect.fnUntraced(function* ({ call, commands, commit, location }: CommitContext) {
  const commitTop = yield* toplevel(location);

  const openers = Array.filter(Array.filter(commands, createsBranch), (command) => {
    return !pointedElsewhere(command) && chainedBefore(call.command, command.command.segment, commit.command.segment);
  });

  const found = yield* Effect.findFirst(openers, (opener) => {
    return Option.match(opener.location, {
      onNone: Function.constant(Effect.succeed(false)),
      onSome: (openerLocation) => {
        return Effect.map(toplevel(openerLocation), (top) => {
          return Option.isSome(top) && Option.contains(commitTop, top.value);
        });
      },
    });
  });

  return Option.isSome(found);
});

/**
 * The refusal of a commit on a shared branch, unless a merge is in progress or the line opened a branch first.
 */
const protectedBranchDecision = Effect.fnUntraced(function* (options: BranchNameOptions, context: CommitContext, branch: string) {
  const allows = options.allowOnProtectedWhen;
  const merging = Array.contains(allows, 'merge_in_progress') && (yield* namesCommit(context.location, 'MERGE_HEAD'));
  const opened = Array.contains(allows, 'branch_created_in_same_command') && (yield* openedBefore(context));

  if (merging || opened) {
    return Option.none();
  }

  return refusal(`Blocked: this commit would land on ${branch}, a shared branch.`, 'Move the work onto a branch of its own first: git switch -c <task type>/<issue key>-<slug>, then commit.');
});

/**
 * Whether the branch has no commit of its own yet, counted from the first base candidate that exists; false without a
 * base.
 */
const firstCommitPending = Effect.fnUntraced(function* (options: BranchNameOptions, location: GitLocation) {
  const base = yield* firstCommit(location, options.baseCandidates);

  if (Option.isNone(base)) {
    return false;
  }

  const count = yield* commitsSince(location, base.value);

  return Option.contains(count, 0);
});

/**
 * Whether the branch's name is judged now: at every commit, or only while the branch has no commit of its own since
 * the first base that exists (none: judged never).
 */
const judgedNow = (options: BranchNameOptions, location: GitLocation) => {
  return Match.value(options.checkOn).pipe(
    Match.when('every_commit', Function.constant(Effect.succeed(true))),
    Match.orElse(() => {
      return firstCommitPending(options, location);
    }),
  );
};

/**
 * The refusal of a first commit on a branch whose name does not follow the convention.
 */
const nameDecision = Effect.fnUntraced(function* (options: BranchNameOptions, location: GitLocation, branch: string) {
  const deployBranches = yield* deployBranchesWith(options.deployBranches);

  if (exemptBranch(branch, options.exempt, deployBranches) || !(yield* judgedNow(options, location))) {
    return Option.none();
  }

  return Option.flatMap(nameFault(branch, options), (fault) => {
    return refusal(`Blocked: the branch name ${branch} does not follow <task type>/<issue key>-<slug>: ${fault}.`, 'Rename the branch while it has no commits of its own: git branch -m <task type>/<issue key>-<slug>, then commit as a separate command.');
  });
});

/**
 * The Decision for one commit: a repository without the forge remote, outside any repository and on a detached `HEAD`
 * is left alone; a commit whose folder cannot be followed is judged where the line starts.
 */
const commitDecision = Effect.fnUntraced(function* (options: BranchNameOptions, context: CommitContext) {
  const branch = yield* currentBranch(context.location);

  if (Option.isNone(branch) || !(yield* hasRemote(context.location, options.forgeRemote))) {
    return Option.none();
  }

  if (listed(options.protectedBranches, branch.value)) {
    return yield* protectedBranchDecision(options, context, branch.value);
  }

  return yield* nameDecision(options, context.location, branch.value);
});

/**
 * The Decision of `branch-name` for a Bash call: the first refusal of any of its commits.
 */
const branchNameDecision = (options: BranchNameOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const commands = gitCommands(call.command, start);

    const commits = Array.filter(commands, (command) => {
      return Option.contains(command.invocation.subcommand, 'commit');
    });

    const decisions = yield* Effect.forEach(
      commits,
      (commit) => {
        return commitDecision(options, {
          call,
          commands,
          commit,
          location: Option.getOrElse(commit.location, () => {
            return folderLocation(start.cwd);
          }),
        });
      },
      {
        concurrency: 1,
      },
    );

    return Array.findFirst(decisions, Option.isSome).pipe(Option.flatten);
  });
};

/**
 * The rule of `branch-name` for the given options, on the git reads of its context.
 */
export const branchNameRule = (options: BranchNameOptions) => {
  return bashRule(['PreToolUse'], branchNameDecision(options));
};

/**
 * `branch-name` (P5): refuses a commit on a shared branch (`protectedBranches`) unless a merge is in progress or the
 * same line opened a branch first, and the first commit on a branch whose name is not `<task type>/<issue key>-<slug>`.
 */
export const BRANCH_NAME_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: (options) => {
    return onLiveGit(branchNameRule(options));
  },
  name: PolicyConstructorNameSchema.make('branch-name'),
  options: BranchNameOptionsSchema,
  timeout: Duration.seconds(5),
});
