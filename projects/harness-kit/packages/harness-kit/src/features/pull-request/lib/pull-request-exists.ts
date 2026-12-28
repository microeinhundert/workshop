import { Array, Effect, Function, Option, pipe, String } from 'effect';

import { headPullRequest } from '#src/features/forge/lib/branch-pull-request.ts';
import { copyTarget, isListed, originalBranch, withoutWorktreeSuffix } from '#src/features/git/model/branch-conventions.ts';
import { deployBranchesWith } from '#src/features/project/lib/deploy-branches.ts';
import { commitBeyond, commitOf, isAncestor, mergeBase, remoteBranches, sharedBranchesAt } from '#src/features/pull-request/api/branch-refs.ts';
import { ownCommit } from '#src/features/pull-request/lib/pull-request-inherited.ts';
import { recentlySeen, rememberSeen } from '#src/features/pull-request/lib/seen-pull-requests.ts';
import { OwedRequest, owedRequestObjection, safeBase } from '#src/features/pull-request/model/owed-request.ts';
import type { PrExistsOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import type { Objection, StopInput } from '#src/features/session/lib/stop-check.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * A fork point of a work branch with a candidate base: the candidate and the commit.
 */
interface ForkPoint {
  readonly commit: string;
  readonly ref: string;
}

/**
 * The fork points of a branch, and the newest of them.
 */
interface Forks {
  readonly forks: readonly ForkPoint[];
  readonly point: ForkPoint;
}

/**
 * A touched branch, the commit it is at, and the options it is judged by.
 */
interface TouchedTip {
  readonly options: PrExistsOptions;
  readonly tip: string;
  readonly touch: Touch;
}

/**
 * What judging one stop needs besides the touched branch: the stop, the options and the deploy branches.
 */
interface ExistsContext {
  readonly deploy: readonly string[];
  readonly input: StopInput;
  readonly options: PrExistsOptions;
}

/**
 * The name of a remote branch without its remote.
 */
const branchName = (ref: string, options: PrExistsOptions) => {
  return pipe(ref, String.slice(options.remote.length + 1));
};

/**
 * Whether a remote branch is one of the globs' branches, and not the work branch itself.
 */
const isNamed = (touch: Touch, options: PrExistsOptions, globs: readonly string[]) => {
  return (ref: string) => {
    const name = branchName(ref, options);

    return name !== touch.branch && isListed(globs, name);
  };
};

/**
 * The remote branches a work branch may be cut from: the shared ones, then the integration branches other than its
 * own, in that order.
 */
const baseCandidates = Effect.fnUntraced(function* (touch: Touch, options: PrExistsOptions, shared: readonly string[]) {
  const remotes = yield* remoteBranches(touch.root, options.remote);

  return [...Array.filter(remotes, isNamed(touch, options, shared)), ...Array.filter(remotes, isNamed(touch, options, options.integrationBranches))];
});

/**
 * The remote branches the work branch builds on that no base holds yet: merged into it, not its own or its copies',
 * with a commit beyond the bases.
 */
const dependencies = Effect.fnUntraced(function* (touch: Touch, candidates: readonly string[], options: PrExistsOptions) {
  const merged = yield* remoteBranches(touch.root, options.remote, Option.some(touch.branch));
  const own = `${options.remote}/${originalBranch(touch.branch, options.copies)}`;

  const others = Array.filter(merged, (ref) => {
    return !Array.contains(candidates, ref) && !pipe(ref, String.startsWith(own));
  });

  return yield* Effect.filter(
    others,
    (ref) => {
      return Effect.map(commitBeyond(touch.root, ref, candidates), Option.isSome);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The fork point of the branch with a candidate, if they share history.
 */
const forkPoint = (touch: Touch) => {
  return (ref: string) => {
    return Effect.map(
      mergeBase(touch.root, ref, touch.branch),
      Option.map((commit): ForkPoint => {
        return {
          commit,
          ref,
        };
      }),
    );
  };
};

/**
 * The fork points of the branch with each candidate that shares history with it.
 */
const forkPoints = Effect.fnUntraced(function* (touch: Touch, candidates: readonly string[]) {
  const points = yield* Effect.forEach(candidates, forkPoint(touch), {
    concurrency: 1,
  });

  return Array.getSomes(points);
});

/**
 * The newest fork point, every other one its ancestor; the first listed on a tie.
 */
const newestFork = (touch: Touch, forks: readonly ForkPoint[]) => {
  return Effect.findFirst(forks, (fork) => {
    const descendants = Effect.filter(
      forks,
      (other) => {
        return Effect.map(isAncestor(touch.root, other.commit, fork.commit), (ancestor) => {
          return !ancestor;
        });
      },
      {
        concurrency: 1,
      },
    );

    return Effect.map(descendants, Array.isReadonlyArrayEmpty);
  });
};

/**
 * The integration branch whose tip is the fork point, which wins over a protected branch forked at the same commit.
 */
const integrationAt = (touch: Touch, { forks, point }: Forks, options: PrExistsOptions) => {
  const integrations = Array.filter(forks, (fork) => {
    return isListed(options.integrationBranches, branchName(fork.ref, options));
  });

  return Effect.findFirst(integrations, (fork) => {
    return Effect.map(commitOf(touch.root, fork.ref), Option.contains(point.commit));
  });
};

/**
 * The base a pull request targets: the candidate whose fork point with the branch is the newest, an integration
 * branch at that point first; none when no candidate shares history with the branch.
 */
const chooseBase = Effect.fnUntraced(function* (touch: Touch, candidates: readonly string[], options: PrExistsOptions) {
  const forks = yield* forkPoints(touch, candidates);
  const newest = yield* newestFork(touch, forks);

  if (Option.isNone(newest)) {
    return Option.none<string>();
  }

  const integration = yield* integrationAt(
    touch,
    {
      forks,
      point: newest.value,
    },
    options,
  );

  const chosen = Option.getOrElse(integration, Function.constant(newest.value));

  return Option.some(branchName(chosen.ref, options));
});

/**
 * The revision a worktree copy's sibling is at: its remote branch when fetched, else its local one.
 */
const siblingRef = Effect.fnUntraced(function* (touch: Touch, sibling: string, options: PrExistsOptions) {
  const remote = `${options.remote}/${sibling}`;
  const fetched = yield* commitOf(touch.root, remote);

  if (Option.isNone(fetched)) {
    return sibling;
  }

  return remote;
});

/**
 * The sibling a worktree copy answers through: the branch it copies, for a `-N` copy that is not made for one target.
 */
const siblingOf = (touch: Touch, options: PrExistsOptions) => {
  const sibling = withoutWorktreeSuffix(touch.branch, options.copies);
  const copy = sibling !== touch.branch && Option.isNone(copyTarget(touch.branch, options.copies));

  return Option.liftPredicate(sibling, Function.constant(copy));
};

/**
 * What a worktree copy owes its sibling, whose pull request is given: nothing when it holds nothing beyond the
 * sibling, a push to the sibling when its pull request is open; none to ask about the copy's own request.
 */
const owedToSibling = Effect.fnUntraced(function* (touched: TouchedTip, sibling: string, open: boolean) {
  const { tip, touch } = touched;
  const ref = yield* siblingRef(touch, sibling, touched.options);
  const beyond = yield* commitBeyond(touch.root, touch.branch, [ref]);
  const behind = yield* commitBeyond(touch.root, ref, [touch.branch]);

  if (Option.isNone(beyond)) {
    return Option.some(Option.none<OwedRequest>());
  }

  const push = OwedRequest.Sibling({
    behind: Option.isSome(behind),
    sibling,
    tip,
    touch,
  });

  return Option.liftPredicate(Option.some(push), Function.constant(open));
});

/**
 * What a worktree copy whose sibling has a pull request owes (`owedToSibling`); none (`Option.none`) for a branch that
 * is no copy or whose sibling has no pull request, to ask about its own request.
 */
const siblingAnswer = Effect.fnUntraced(function* (touched: TouchedTip) {
  const sibling = siblingOf(touched.touch, touched.options);

  const pullRequest = yield* Option.match(sibling, {
    onNone: Function.constant(Effect.succeedNone),
    onSome: headPullRequest,
  });

  if (Option.isNone(sibling) || Option.isNone(pullRequest)) {
    return Option.none<Option.Option<OwedRequest>>();
  }

  return yield* owedToSibling(touched, sibling.value, pullRequest.value.state === 'open');
});

/**
 * The bases and dependencies of a work branch, when it holds a commit of its own beyond them (`ownCommit`); none when
 * it holds none or has no base fetched.
 */
const pendingCandidates = Effect.fnUntraced(function* (touch: Touch, options: PrExistsOptions, shared: readonly string[]) {
  const bases = yield* baseCandidates(touch, options, shared);
  const beyondBases = yield* commitBeyond(touch.root, touch.branch, bases);

  if (!Array.isReadonlyArrayNonEmpty(bases) || Option.isNone(beyondBases)) {
    return Option.none<readonly string[]>();
  }

  const pending = yield* dependencies(touch, bases, options);
  const candidates = [...bases, ...pending];
  const own = yield* ownCommit(touch, options, candidates);

  return Option.as(own, candidates);
});

/**
 * Whether a touched branch is never asked: a shared or deploy branch, gone, or found with a pull request lately.
 */
const spared = Effect.fnUntraced(function* (context: ExistsContext, touch: Touch, shared: readonly string[]) {
  if (isListed([...shared, ...context.deploy], touch.branch)) {
    return true;
  }

  return yield* recentlySeen(context.input, touch, context.options.seenMinutes);
});

/**
 * What a branch that answers for no sibling owes: nothing when it has a pull request in any state (remembered, so the
 * next stops ask nothing), else its own pull request against its base.
 */
const ownRequest = Effect.fnUntraced(function* (context: ExistsContext, { tip, touch }: TouchedTip, candidates: readonly string[]) {
  const own = yield* headPullRequest(touch.branch);

  if (Option.isSome(own)) {
    yield* rememberSeen(context.input, touch);

    return Option.none<OwedRequest>();
  }

  const base = yield* chooseBase(touch, candidates, context.options);

  return Option.some(
    OwedRequest.Open({
      base: safeBase(base),
      tip,
      touch,
    }),
  );
});

/**
 * What a branch with pending commits owes: its sibling's push, else nothing when it has a pull request in any state,
 * else its own pull request against its base.
 */
const owedRequest = Effect.fnUntraced(function* (context: ExistsContext, touch: Touch, candidates: readonly string[]) {
  const commit = yield* commitOf(touch.root, touch.branch);
  const tip = Option.getOrElse(commit, Function.constant(touch.branch));

  const sibling = yield* siblingAnswer({
    options: context.options,
    tip,
    touch,
  });

  if (Option.isSome(sibling)) {
    return sibling.value;
  }

  return yield* ownRequest(
    context,
    {
      options: context.options,
      tip,
      touch,
    },
    candidates,
  );
});

/**
 * What one touched branch owes; none when it is spared or holds no commit beyond its bases.
 */
const owedBy = Effect.fnUntraced(function* (context: ExistsContext, touch: Touch) {
  const shared = yield* sharedBranchesAt(touch.root, context.options);

  if (yield* spared(context, touch, shared)) {
    return Option.none<OwedRequest>();
  }

  const candidates = yield* pendingCandidates(touch, context.options, shared);

  if (Option.isNone(candidates)) {
    return Option.none<OwedRequest>();
  }

  return yield* owedRequest(context, touch, candidates.value);
});

/**
 * The `judge` of the PR-exists check (P13): every touched work branch with commits beyond the branches it was cut from
 * must have a pull request (in any state), or push to its worktree sibling's open one. It objects once per state.
 */
export const judgePullRequestExists = (options: PrExistsOptions) => {
  return Effect.fnUntraced(function* (touches: readonly [Touch, ...Touch[]], input: StopInput) {
    const deploy = yield* deployBranchesWith([]);

    const context: ExistsContext = {
      deploy,
      input,
      options,
    };

    const owed = yield* Effect.forEach(
      Array.dedupe(touches),
      (touch) => {
        return owedBy(context, touch);
      },
      {
        concurrency: 1,
      },
    );

    const found = Array.getSomes(owed);

    if (!Array.isReadonlyArrayNonEmpty(found)) {
      return Option.none<Objection>();
    }

    return Option.some(owedRequestObjection(found, options));
  });
};
