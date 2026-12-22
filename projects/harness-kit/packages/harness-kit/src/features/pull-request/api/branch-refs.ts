import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Option, pipe, Schema, String } from 'effect';

import { GitReads, outputLines } from '#src/features/git/api/git-reads.ts';
import { folderLocation } from '#src/features/git/lib/command-start.ts';
import { defaultBranch, sharedBranches } from '#src/features/git/lib/git-facts.ts';
import { GitReadFailed } from '#src/features/git/model/git-failures.ts';

/**
 * The output of a git read in a working copy; none when git refused it (an unknown revision, a ref that is missing).
 */
const gitRead = (root: string, args: readonly string[]) => {
  return GitReads.use((gitReads) => {
    return gitReads.read(folderLocation(root), args);
  });
};

/**
 * The shared branches of a working copy's repository: those the options name, else the default branch of their remote,
 * read once a call.
 */
export const sharedBranchesAt = (
  root: string,
  options: {
    readonly protectedBranches?: readonly string[];
    readonly remote: string;
  },
) => {
  return sharedBranches(Option.fromUndefinedOr(options.protectedBranches), defaultBranch(folderLocation(root), options.remote));
};

/**
 * The lines of a git read, none when git refused it.
 */
const gitLines = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const output = yield* gitRead(root, args);

  return pipe(output, Option.map(outputLines), Option.getOrElse(Array.empty<string>));
});

/**
 * The branches of a remote as `<remote>/<name>`, those reachable from `merged` only when it is given.
 */
export const remoteBranches = (root: string, remote: string, merged: Option.Option<string> = Option.none()) => {
  const mergedArgs = Option.match(merged, {
    onNone: Array.empty<string>,
    onSome: (tip) => {
      return [`--merged=${tip}`];
    },
  });

  return Effect.map(gitLines(root, ['for-each-ref', ...mergedArgs, '--format=%(refname:short)', `refs/remotes/${remote}/`]), (names) => {
    return Array.filter(names, (name) => {
      return name !== `${remote}/HEAD` && name !== remote;
    });
  });
};

/**
 * A commit reachable from the tip and from none of the excluded revisions, if one is.
 */
export const commitBeyond = Effect.fnUntraced(function* (root: string, tip: string, excluded: readonly string[]) {
  const lines = yield* gitLines(root, ['rev-list', '-1', tip, '--not', ...excluded, '--']);

  return Array.head(lines);
});

/**
 * Reads the count `git rev-list --count` prints.
 */
const decodeCount = Schema.decodeOption(DigitsNumberSchema);

/**
 * How many commits the tip has that the base lacks, both known to git ({@link commitOf}). Fails with `GitReadFailed`
 * where git refuses or answers with anything but a count, which says nothing about the two.
 */
export const countBeyond = Effect.fnUntraced(function* (root: string, base: string, tip: string) {
  const args = ['rev-list', '--count', `${base}..${tip}`, '--'];
  const output = yield* gitRead(root, args);
  const count = Option.flatMap(output, decodeCount);

  if (Option.isSome(count)) {
    return count.value;
  }

  const problem = Option.match(output, {
    onNone: Function.constant('it ended with an error'),
    onSome: (printed) => {
      return `it printed no count: "${printed}"`;
    },
  });

  return yield* GitReadFailed.make({
    message: `git ${Array.join(args, ' ')} in ${root} gave no answer: ${problem}`,
  });
});

/**
 * The commit a revision names, if it names one in this working copy.
 */
export const commitOf = Effect.fnUntraced(function* (root: string, revision: string) {
  const output = yield* gitRead(root, ['rev-parse', '--verify', '--quiet', `${revision}^{commit}`]);

  return Option.filter(Option.map(output, String.trim), String.isNonEmpty);
});

/**
 * The best common ancestor of two revisions, if they have one.
 */
export const mergeBase = Effect.fnUntraced(function* (root: string, first: string, second: string) {
  const output = yield* gitRead(root, ['merge-base', first, second]);

  return Option.filter(Option.map(output, String.trim), String.isNonEmpty);
});

/**
 * The commit of a revision's reflog that the branch descends from (`git merge-base --fork-point`), if the reflog has
 * one: the old tip of a rebased, amended or advanced branch the other was cut from.
 */
export const reflogForkPoint = Effect.fnUntraced(function* (root: string, revision: string, branch: string) {
  const output = yield* gitRead(root, ['merge-base', '--fork-point', revision, branch]);

  return Option.filter(Option.map(output, String.trim), String.isNonEmpty);
});

/**
 * Whether the first commit is an ancestor of the second (or the same).
 */
export const isAncestor = Effect.fnUntraced(function* (root: string, ancestor: string, descendant: string) {
  const output = yield* gitRead(root, ['merge-base', '--is-ancestor', ancestor, descendant]);

  return Option.isSome(output);
});

/**
 * The branch a working copy has checked out, if any.
 */
export const checkedOutBranch = Effect.fnUntraced(function* (root: string) {
  const output = yield* gitRead(root, ['symbolic-ref', '--short', '-q', 'HEAD']);

  return Option.filter(Option.map(output, String.trim), String.isNonEmpty);
});
