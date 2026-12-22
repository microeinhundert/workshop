import type { GitFailed } from '@microeinhundert/git';
import { Duration, Effect } from 'effect';

import { CommentGitUnanswered } from '#src/features/comments/model/comment-failures.ts';

/**
 * How long a question to git may take: each reads the working copy's index or one difference.
 */
export const GIT_DEADLINE = Duration.seconds(30);

/**
 * A question to git whose failure says that the check of comments asked it, in git's own words.
 */
export const askGit = Effect.mapError((failure: GitFailed) => {
  return CommentGitUnanswered.make({
    message: `comments: ${failure.message}`,
  });
});
