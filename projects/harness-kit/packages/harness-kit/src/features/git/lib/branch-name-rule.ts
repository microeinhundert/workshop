import { LookupTable } from '@microeinhundert/effect-kit';
import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, Match, Option, Predicate } from 'effect';

import type { GitReads } from '#src/features/git/api/git-reads.ts';
import { bashRule, refusal } from '#src/features/git/lib/bash-guard.ts';
import { deployBranchesWith, folderLocation } from '#src/features/git/lib/command-start.ts';
import { commitsSince, currentBranch, defaultBranch, firstCommit, knowsRemote, namesCommit, sharedBranches, toplevel } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { listed } from '#src/features/git/model/branch-conventions.ts';
import { type BranchNameOptions, exemptBranch, nameFault } from '#src/features/git/model/branch-name.ts';
import { chainedBefore } from '#src/features/git/model/command-chain.ts';
import type { GitReadFailed } from '#src/features/git/model/git-failures.ts';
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
    return CREATING_OPTIONS.lookup(subcommand);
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
 * A commit as the guard judges it once it is on a branch: its context and the read of the repository's default branch
 * on the forge remote, made at most once for the commit however many of its checks use it.
 */
interface BranchCommit extends CommitContext {
  readonly repositoryDefault: Effect.Effect<string, GitReadFailed, GitReads>;
}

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
 * The revisions a branch's own commits are counted from: the configured candidates, else the repository's default
 * branch on the forge remote, then locally.
 */
const baseCandidates = (options: BranchNameOptions, commit: BranchCommit) => {
  if (Predicate.isNotUndefined(options.baseCandidates)) {
    return Effect.succeed(options.baseCandidates);
  }

  return Effect.map(commit.repositoryDefault, (branch) => {
    return [`${options.forgeRemote}/${branch}`, branch];
  });
};

/**
 * Whether the branch has no commit of its own yet, counted from the first base candidate that exists; false without a
 * base.
 */
const firstCommitPending = Effect.fnUntraced(function* (options: BranchNameOptions, commit: BranchCommit) {
  const candidates = yield* baseCandidates(options, commit);
  const base = yield* firstCommit(commit.location, candidates);

  if (Option.isNone(base)) {
    return false;
  }

  const count = yield* commitsSince(commit.location, base.value);

  return Option.contains(count, 0);
});

/**
 * Whether the branch's name is judged now: at every commit, or only while the branch has no commit of its own since
 * the first base that exists (none: judged never).
 */
const judgedNow = (options: BranchNameOptions, commit: BranchCommit) => {
  return Match.value(options.checkOn).pipe(
    Match.when('every_commit', Function.constant(Effect.succeed(true))),
    Match.when('first_commit', () => {
      return firstCommitPending(options, commit);
    }),
    Match.exhaustive,
  );
};

/**
 * The refusal of a first commit on a branch whose name does not follow the convention.
 */
const nameDecision = Effect.fnUntraced(function* (options: BranchNameOptions, commit: BranchCommit, branch: string) {
  const deployBranches = yield* deployBranchesWith(options.deployBranches);

  if (exemptBranch(branch, options.exempt, deployBranches) || !(yield* judgedNow(options, commit))) {
    return Option.none();
  }

  return Option.flatMap(nameFault(branch, options), (fault) => {
    return refusal(`Blocked: the branch name ${branch} does not follow <task type>/<issue key>-<slug>: ${fault}.`, 'Rename the branch while it has no commits of its own: git branch -m <task type>/<issue key>-<slug>, then commit as a separate command.');
  });
});

/**
 * The Decision for one commit: a repository that neither has the forge remote configured nor holds refs of it (a
 * scratch repository), outside any repository and on a detached `HEAD` is left alone; one that holds the remote's refs
 * without the remote, such as a clone whose remote was removed, is judged with the default shared branches. A commit
 * whose folder cannot be followed is judged where the line starts.
 */
const commitDecision = Effect.fnUntraced(function* (options: BranchNameOptions, context: CommitContext) {
  const branch = yield* currentBranch(context.location);

  if (Option.isNone(branch) || !(yield* knowsRemote(context.location, options.forgeRemote))) {
    return Option.none();
  }

  const repositoryDefault = yield* Effect.cached(defaultBranch(context.location, options.forgeRemote));

  const commit: BranchCommit = {
    ...context,
    repositoryDefault,
  };

  const shared = yield* sharedBranches(Option.fromUndefinedOr(options.protectedBranches), repositoryDefault);

  if (listed(shared, branch.value)) {
    return yield* protectedBranchDecision(options, context, branch.value);
  }

  return yield* nameDecision(options, commit, branch.value);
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
  return bashRule(branchNameDecision(options));
};
