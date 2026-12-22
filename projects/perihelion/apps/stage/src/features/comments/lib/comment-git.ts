import { type GitFailed, gitText } from '@microeinhundert/git';
import { Duration, Effect, Path } from 'effect';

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

/**
 * The folder of the repository a stage lies in, as seen from the stage's.
 */
export const repositoryFolder = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const up = yield* askGit(gitText(root, ['rev-parse', '--show-cdup'], GIT_DEADLINE));

  return path.resolve(root, up);
});
