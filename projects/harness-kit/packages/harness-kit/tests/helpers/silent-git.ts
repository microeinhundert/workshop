import { Effect } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { gitReadFailed } from '#src/features/git/model/git-failures.ts';

/**
 * Git reads that give no answer, as on a machine where `git` cannot be started.
 */
export const SILENT_GIT = GitReads.of({
  read: (location, args) => {
    return Effect.fail(
      gitReadFailed({
        args,
        folder: location.folder,
        problem: 'spawn git ENOENT',
      }),
    );
  },
});
