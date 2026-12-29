import { answering } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { cleanMergedBranches } from '#src/features/branches/lib/branch-cleanup.ts';

/**
 * What `merged-branches` is given.
 */
interface MergedBranchesInput {
  readonly shouldDelete: boolean;
}

/**
 * `merged-branches`: lists the branches that were merged into the default one, and deletes them where it is asked to.
 */
export const mergedBranchesCommand = Command.make(
  'merged-branches',
  {
    shouldDelete: Flag.Boolean('delete').pipe(Flag.withDefault(false), Flag.withDescription('Delete each branch of the list that nothing keeps')),
  },
  Effect.fn('mergedBranchesCommand')(function* ({ shouldDelete }: MergedBranchesInput) {
    yield* cleanMergedBranches('.', shouldDelete);
  }, answering),
).pipe(Command.withDescription('List the branches a pull request merged into the default branch, each with why it stays where it does; without --delete it only reads'));
