import { Array, Console, Effect, Option } from 'effect';

import { branchPullRequests, deleteBranch, unprotectedBranches } from '#src/features/branches/api/github-branches.ts';
import { branchLine, DEFAULT_BRANCH, mergedBranches } from '#src/features/branches/model/merged-branches.ts';
import { repositoryOf } from '#src/shared/api/origin-repository.ts';

/**
 * Prints the branches of the working copy's repository that were merged into the default one, each with why it stays
 * where it does. With `shouldDelete` it deletes the others, one after another, and prints each once it is gone.
 */
export const cleanMergedBranches = Effect.fn('cleanMergedBranches')(function* (root: string, shouldDelete: boolean) {
  const repository = yield* repositoryOf(root);

  // The branches are read first: one that is pushed to in between then differs from its pull request, and stays.
  const branches = yield* unprotectedBranches(repository);
  const pullRequests = yield* branchPullRequests(repository);
  const merged = mergedBranches(branches, pullRequests);

  if (Array.isReadonlyArrayEmpty(merged)) {
    return yield* Console.log(`None of the ${branches.length} branches was merged into ${DEFAULT_BRANCH}.`);
  }

  yield* Effect.forEach(
    merged,
    Effect.fnUntraced(function* (mergedBranch) {
      if (shouldDelete && Option.isNone(mergedBranch.keptFor)) {
        yield* deleteBranch(repository, mergedBranch.branch);
      }

      yield* Console.log(branchLine(mergedBranch, shouldDelete));
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});
