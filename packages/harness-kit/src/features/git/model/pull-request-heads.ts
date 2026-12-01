import { Array, Function, Option, pipe, String } from 'effect';

import { type Copies, copyTarget, withoutWorktreeSuffix } from '#src/features/git/model/branch-conventions.ts';
import { checkedRegExp, type RegExpText } from '#src/shared/model/regexp-text.ts';

/**
 * An open pull request as the head gate reads it: its number and head branch.
 */
export interface OpenPullRequest {
  readonly head: string;
  readonly number: number;
}

/**
 * The issue key a branch names: the key pattern's first group, read from the branch's last path segment and
 * uppercased (`feature/abc-12-x` gives `ABC-12`); none for a branch without one.
 */
export const branchKey = (branch: string, keyPattern: RegExpText) => {
  const segment = pipe(branch, String.split('/'), Array.lastNonEmpty);

  return pipe(
    segment,
    String.match(checkedRegExp(keyPattern)),
    Option.flatMap((match) => {
      return Option.fromUndefinedOr(match[1] ?? match[0]);
    }),
    Option.map(String.toUpperCase),
  );
};

/**
 * Whether two branches are copies of one change made for different targets (`x-onto-main`, `x-onto-release`), rather
 * than a branch and its worktree copy, so neither pushes over the other's pull request.
 */
export const differingTargetCopies = (first: string, second: string, copies: Copies) => {
  const firstTarget = copyTarget(first, copies);
  const secondTarget = copyTarget(second, copies);

  if (withoutWorktreeSuffix(first, copies) === withoutWorktreeSuffix(second, copies) || Option.isNone(secondTarget)) {
    return false;
  }

  return Option.isSome(firstTarget) && firstTarget.value !== secondTarget.value;
};

/**
 * What the head gate judges a destination by: the open pull requests, the key pattern and the copy suffixes.
 */
export interface HeadRules {
  readonly copies: Copies;
  readonly keyPattern: RegExpText;
  readonly pullRequests: readonly OpenPullRequest[];
}

/**
 * The pull request whose head a push to the destination would bypass: the one open pull request whose head names the
 * destination's issue key, when the destination is not that head and not a copy of it for another target. Two open
 * pull requests for one key, or none, leave the push alone.
 */
export const bypassedPullRequest = (destination: string, rules: HeadRules) => {
  const key = branchKey(destination, rules.keyPattern);

  const tracking = Array.filter(rules.pullRequests, (pullRequest) => {
    return Option.isSome(key) && Option.contains(branchKey(pullRequest.head, rules.keyPattern), key.value);
  });

  return pipe(
    Option.liftPredicate(tracking, (found) => {
      return found.length === 1;
    }),
    Option.flatMap(Array.head),
    Option.filter((pullRequest) => {
      return pullRequest.head !== destination && !differingTargetCopies(destination, pullRequest.head, rules.copies);
    }),
    Option.map((pullRequest) => {
      return {
        key: Option.getOrElse(key, Function.constant('')),
        pullRequest,
      };
    }),
  );
};
