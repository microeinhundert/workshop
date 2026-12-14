import { ToolFailed } from '@microeinhundert/effect-kit';
import { type GitFailed, gitText, headCommit } from '@microeinhundert/git';
import { Array, Effect, Option, String } from 'effect';

import type { PullRequest } from '#src/features/pull-request/api/pull-requests.ts';
import { QUICK_TOOL } from '#src/shared/model/tool-deadlines.ts';

/**
 * The commits the checkout stands on: its `HEAD` and, when `HEAD` is a merge commit such as the one GitHub tests a
 * pull request on, the commit merged into it.
 */
interface CheckoutCommits {
  readonly head: string;
  readonly mergedHead: Option.Option<string>;
}

/**
 * Whether the checkout is the pull request's code: its head commit, or a merge commit of it.
 */
export const isCheckoutOf = ({ head, mergedHead }: CheckoutCommits, headCommit: string) => {
  return head === headCommit || Option.contains(mergedHead, headCommit);
};

/**
 * How a raw commit object names a parent.
 */
const PARENT_LINE = 'parent ';

/**
 * The commit merged into a merge commit: the second `parent` line of its raw object, which a shallow clone keeps
 * although it cuts the parents themselves.
 */
export const mergedCommit = (rawCommit: string) => {
  const parents = Array.filter(String.split(rawCommit, '\n'), String.startsWith(PARENT_LINE));

  return Option.map(Array.get(parents, 1), String.slice(PARENT_LINE.length));
};

/**
 * The failure of a git read of the checkout as the tool failure the command line prints: git's own words, with what it
 * wrote to standard error where it refused.
 */
const gitToolFailed = (failure: GitFailed) => {
  return ToolFailed.make({
    message: failure.message,
    output: failure.reason._tag === 'GitRefused' ? failure.reason.stderr : '',
  });
};

/**
 * Fails unless the checkout is the pull request's code: a run plans from the pull request's diff but starts the Site
 * from the checkout, so a checkout of another commit would test code the pull request does not hold.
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
      message: `The checkout is at ${head}, not at pull request #${pullRequest.number}'s head ${pullRequest.headCommit}; check it out first (gh pr checkout ${pullRequest.number}).`,
      output: '',
    });
  }

  return pullRequest;
});
