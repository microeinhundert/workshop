import { ToolFailed, unfinishedReport } from '@microeinhundert/effect-kit';
import { type GitFailed, gitText, headCommit } from '@microeinhundert/git';
import { Array, Effect, Function, Match, Option, String } from 'effect';

import { checkoutCommand } from '#src/features/pull-request/model/github-checkout-command.ts';
import type { PullRequest } from '#src/features/pull-request/model/pull-request.ts';
import { QUICK_TOOL } from '#src/shared/model/tool-deadlines.ts';

/**
 * The commits the checkout stands on: its `HEAD` and, when `HEAD` is a merge commit
 * such as the one GitHub tests a pull request on, the commit merged into it.
 */
interface CheckoutCommits {
  readonly head: string;
  readonly mergedHead: Option.Option<string>;
}

/**
 * Whether the checkout is the pull request's code: its head commit, or a merge commit of it.
 */
export const isCheckoutOf = ({ head, mergedHead }: CheckoutCommits, expected: string) => {
  return head === expected || Option.contains(mergedHead, expected);
};

/**
 * How a raw commit object names a parent.
 */
const PARENT_LINE = 'parent ';

/**
 * The commit merged into a merge commit: the second `parent` line of its raw
 * object, which a shallow clone keeps although it cuts the parents themselves.
 */
export const mergedCommit = (rawCommit: string) => {
  const parents = Array.filter(String.split(rawCommit, '\n'), String.startsWith(PARENT_LINE));

  return Option.map(Array.get(parents, 1), String.slice(PARENT_LINE.length));
};

/**
 * The failure of a git read of the checkout as the tool failure the command line prints: git's own words, which end in
 * what it wrote to standard error where it refused, with what it printed where a signal stopped it.
 */
export const gitToolFailed = (failure: GitFailed) => {
  return ToolFailed.make({
    message: failure.message,
    output: Match.value(failure.reason).pipe(
      Match.tag('GitRefused', Function.constant('')),
      Match.orElse((reason) => {
        return unfinishedReport('git', reason).output;
      }),
    ),
  });
};

/**
 * Fails unless the checkout is the pull request's code: a run plans from the pull
 * request's diff, Claude reads the checkout, and the start command serves it, so
 * a checkout of another commit would test code the pull request does not hold.
 */
export const checkPullRequestCheckout = Effect.fn('checkPullRequestCheckout')(function* (pullRequest: PullRequest) {
  const head = yield* Effect.mapError(headCommit('.', QUICK_TOOL), gitToolFailed);
  const rawHead = yield* Effect.mapError(gitText('.', ['cat-file', '-p', head], QUICK_TOOL), gitToolFailed);
  const mergedHead = mergedCommit(rawHead);

  if (
    !isCheckoutOf(
      {
        head,
        mergedHead,
      },
      pullRequest.headCommit,
    )
  ) {
    return yield* ToolFailed.make({
      message: `The checkout is at ${head}, not at pull request #${pullRequest.number}'s head ${pullRequest.headCommit}; check it out first (${checkoutCommand(pullRequest.number)}).`,
      output: '',
    });
  }

  return pullRequest;
});
