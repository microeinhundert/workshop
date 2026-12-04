import { Array, Effect, Option, pipe, String } from 'effect';

import { originalBranch } from '#src/features/git/model/branch-conventions.ts';
import { commitBeyond, reflogForkPoint, remoteBranches } from '#src/features/pull-request/api/branch-refs.ts';
import type { PrExistsOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * The commits the remote branches other than the work branch's own and its copies' were at, in their reflogs, while the
 * work branch was cut from them (`git merge-base --fork-point`): the commits a rebased, amended or advanced parent left
 * on the branch. None where the reflog is empty, as in a fresh clone.
 */
const inheritedCommits = Effect.fnUntraced(function* (touch: Touch, options: PrExistsOptions) {
  const remotes = yield* remoteBranches(touch.root, options.remote);
  const own = `${options.remote}/${originalBranch(touch.branch, options.copies)}`;

  const others = Array.filter(remotes, (ref) => {
    return !pipe(ref, String.startsWith(own));
  });

  const points = yield* Effect.forEach(
    others,
    (ref) => {
      return reflogForkPoint(touch.root, ref, touch.branch);
    },
    {
      concurrency: 1,
    },
  );

  return Array.dedupe(Array.getSomes(points));
});

/**
 * A commit of the work branch's own: one beyond the bases and dependencies and beyond the fork points the reflogs of the
 * remote branches give (`inheritedCommits`), the second only asked when the first is found; where the reflogs give none,
 * the bases and dependencies alone decide.
 */
export const ownCommit = Effect.fnUntraced(function* (touch: Touch, options: PrExistsOptions, candidates: readonly string[]) {
  const beyond = yield* commitBeyond(touch.root, touch.branch, candidates);

  if (Option.isNone(beyond)) {
    return beyond;
  }

  const inherited = yield* inheritedCommits(touch, options);

  return yield* commitBeyond(touch.root, touch.branch, [...candidates, ...inherited]);
});
