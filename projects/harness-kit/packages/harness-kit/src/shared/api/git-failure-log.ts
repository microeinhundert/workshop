import type { GitFailed } from '@microeinhundert/git';
import { Effect } from 'effect';

/**
 * Logs that a git read gave no answer, naming only why (the failure's reason tag, never its message or what git wrote),
 * for a caller that goes on as if it could not tell.
 */
export const logGitReadFailed = (failure: GitFailed) => {
  return Effect.logWarning('git_read_failed').pipe(
    Effect.annotateLogs({
      reason: failure.reason._tag,
    }),
  );
};
