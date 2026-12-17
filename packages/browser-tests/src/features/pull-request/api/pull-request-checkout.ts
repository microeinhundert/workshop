import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, String } from 'effect';
import { ChildProcess } from 'effect/process';

import type { PullRequest } from '#src/features/pull-request/api/pull-requests.ts';
import { checkSuccess, QUICK_TOOL, runTool } from '#src/shared/api/tool-run.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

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
 * What a git command printed, trimmed; a failing command fails.
 */
const git = Effect.fnUntraced(function* (args: readonly string[]) {
  const run = yield* Effect.flatMap(
    runTool(
      'git',
      ChildProcess.make('git', args, {
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      }),
      QUICK_TOOL,
    ),
    checkSuccess,
  );

  return String.trim(run.stdout);
});

/**
 * Fails unless the checkout is the pull request's code: a run plans from the pull request's diff, Claude reads the
 * checkout, and the start command serves it, so a checkout of another commit would test code the pull request does not
 * hold.
 */
export const checkPullRequestCheckout = Effect.fn('checkPullRequestCheckout')(function* (pullRequest: PullRequest) {
  const head = yield* git(['rev-parse', 'HEAD']);
  const rawHead = yield* git(['cat-file', '-p', head]);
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
