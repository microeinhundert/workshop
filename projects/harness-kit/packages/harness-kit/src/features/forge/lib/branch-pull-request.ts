import { Effect, Option, pipe, String } from 'effect';

import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { type Copies, withoutWorktreeSuffix } from '#src/features/git/model/branch-conventions.ts';

/**
 * The newest pull request of a head branch, in any state; none when the forge knows none (`not_found`). Any other
 * failure of the forge fails the read.
 */
export const headPullRequest = Effect.fn('headPullRequest')(function* (branch: string) {
  const forge = yield* Forge;

  return yield* forge
    .prGet({
      branch,
    })
    .pipe(
      Effect.map(Option.some<PullRequest>),
      Effect.catchTag('ExternalNotFound', () => {
        return Effect.succeedNone;
      }),
    );
});

/**
 * The pull request a branch answers for: its own, else, for a worktree's copy (`feature/t-1-x-2`, but not a copy made
 * for one target, `-onto-`), the one of the branch it copies.
 */
export const branchPullRequest = Effect.fn('branchPullRequest')(function* (branch: string, copies: Copies) {
  const own = yield* headPullRequest(branch);
  const original = withoutWorktreeSuffix(branch, copies);

  if (Option.isSome(own) || original === branch || pipe(branch, String.includes(copies.multiTargetSuffix))) {
    return own;
  }

  return yield* headPullRequest(original);
});
