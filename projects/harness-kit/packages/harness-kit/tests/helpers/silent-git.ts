import { Effect } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { GitReadFailed } from '#src/features/git/model/git-failures.ts';

/**
 * Git reads that give no answer, as on a machine where `git` cannot be started.
 */
export const SILENT_GIT = GitReads.of({
  read: () => {
    return Effect.fail(
      GitReadFailed.make({
        message: 'git status gave no answer: spawn git ENOENT',
      }),
    );
  },
});
