import { Array, Effect, Option, pipe, Result } from 'effect';

import { branchPullRequest } from '#src/features/forge/lib/branch-pull-request.ts';
import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { isListed } from '#src/features/git/model/branch-conventions.ts';
import { deployBranchesWith } from '#src/features/project/lib/deploy-branches.ts';
import { checkedOutBranch, commitOf, countBeyond, sharedBranchesAt } from '#src/features/pull-request/api/branch-refs.ts';
import { type BranchRequest, currencyReason, currencyState, owedCurrency } from '#src/features/pull-request/model/pull-request-currency.ts';
import type { PrCurrentOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import type { Objection } from '#src/features/session/lib/stop-check.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * The commands that claim the branch they run on for the PR-current check: a commit, push, merge, revert or
 * cherry-pick.
 */
export const CURRENCY_CLAIMS = {
  git: ['cherry-pick', 'commit', 'merge', 'push', 'revert'],
  pullRequest: [],
};

/**
 * A touched branch and the commit it is at.
 */
interface TouchedTip {
  readonly tip: string;
  readonly touch: Touch;
}

/**
 * How many of the branch's commits the pull request's head lacks: counted from the head commit when this working copy
 * has it, else from the remote branch of the head; 0 when it has neither, and what went wrong where git gives no count.
 */
const aheadOf = Effect.fnUntraced(function* ({ tip, touch }: TouchedTip, pullRequest: PullRequest, options: PrCurrentOptions) {
  const local = yield* commitOf(touch.root, pullRequest.headSha);
  const head = Option.isSome(local) ? pullRequest.headSha : `${options.remote}/${pullRequest.head}`;
  const known = yield* commitOf(touch.root, head);

  if (Option.isNone(known)) {
    return Result.succeed(0);
  }

  return yield* countBeyond(touch.root, head, tip).pipe(Effect.result);
});

/**
 * A touched branch with its open pull request, as git reads it. Its commits are counted only where the checks ask for
 * them.
 */
const readRequest = Effect.fnUntraced(function* (touched: TouchedTip, pullRequest: PullRequest, options: PrCurrentOptions) {
  const { tip, touch } = touched;
  const ahead = Array.contains(options.checks, 'ahead') ? yield* aheadOf(touched, pullRequest, options) : Result.succeed(0);
  const checkedOut = yield* checkedOutBranch(touch.root);

  const request: BranchRequest = {
    ahead,
    branch: touch.branch,
    checkedOut: Option.contains(checkedOut, touch.branch),
    pullRequest,
    root: touch.root,
    tip,
  };

  return request;
});

/**
 * The open pull request a branch answers for, unless it comes from a fork.
 */
const openPullRequest = Effect.fnUntraced(function* (touch: Touch, options: PrCurrentOptions) {
  const found = yield* branchPullRequest(touch.branch, options.copies);

  return Option.filter(found, (candidate) => {
    return candidate.state === 'open' && !candidate.fork;
  });
});

/**
 * Whether a touched branch is a shared or deploy branch, which answers for no pull request.
 */
const sharedOrDeploy = Effect.fnUntraced(function* (touch: Touch, options: PrCurrentOptions, deploy: readonly string[]) {
  const shared = yield* sharedBranchesAt(touch.root, options);

  return isListed(shared, touch.branch) || isListed(deploy, touch.branch);
});

/**
 * A touched branch with its open pull request, read from git: none for a shared or deploy branch, a branch that is
 * gone, one without an open pull request, or one whose pull request comes from a fork.
 */
const branchRequest = Effect.fnUntraced(function* (touch: Touch, options: PrCurrentOptions, deploy: readonly string[]) {
  if (yield* sharedOrDeploy(touch, options, deploy)) {
    return Option.none<BranchRequest>();
  }

  const tip = yield* commitOf(touch.root, `refs/heads/${touch.branch}`);

  if (Option.isNone(tip)) {
    return Option.none<BranchRequest>();
  }

  const pullRequest = yield* openPullRequest(touch, options);

  if (Option.isNone(pullRequest)) {
    return Option.none<BranchRequest>();
  }

  const request = yield* readRequest(
    {
      tip: tip.value,
      touch,
    },
    pullRequest.value,
    options,
  );

  return Option.some(request);
});

/**
 * The `judge` of the PR-current check (P13): the open pull request of every touched branch must carry its commits,
 * have a body edited since its newest commit, owe no answer to a review thread and not stay a draft once its finish
 * comment says it is ready, as the options check. It objects once per state.
 */
export const judgePullRequestCurrent = (options: PrCurrentOptions) => {
  return Effect.fnUntraced(function* (touches: readonly [Touch, ...Touch[]]) {
    const deploy = yield* deployBranchesWith([]);

    const requests = yield* Effect.forEach(
      Array.dedupe(touches),
      (touch) => {
        return branchRequest(touch, options, deploy);
      },
      {
        concurrency: 1,
      },
    );

    const owed = pipe(
      Array.getSomes(requests),
      Array.map((request) => {
        return owedCurrency(request, options);
      }),
      Array.getSomes,
    );

    if (!Array.isReadonlyArrayNonEmpty(owed)) {
      return Option.none<Objection>();
    }

    const objection: Objection = {
      fix: 'Bring each pull request up to date, or say why in your hand-off and end the turn again.',
      reason: currencyReason(owed, options.remote),
      state: currencyState(owed),
    };

    return Option.some(objection);
  });
};
