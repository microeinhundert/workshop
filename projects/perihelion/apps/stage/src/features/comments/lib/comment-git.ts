import { type GitFailed, gitText } from '@microeinhundert/git';
import { Duration, Effect, Path } from 'effect';

import { CommentGitUnanswered } from '#src/features/comments/model/comment-failures.ts';

/**
 * How long a question to git may take: each reads the working copy's index or one difference.
 */
export const GIT_DEADLINE = Duration.seconds(30);

/**
 * What to do where git cannot tell the sources of a stage from what it ignores.
 */
export const NEEDS_CHECKOUT = 'Run it in a git checkout of the repository.';

/**
 * A question to git whose failure says, in git's own words and with what to do, that the check of comments has no
 * answer.
 */
export const askGit = (nextStep: string) => {
  return Effect.mapError((failure: GitFailed) => {
    return CommentGitUnanswered.make({
      message: `comments: ${failure.message}. ${nextStep}`,
    });
  });
};

/**
 * The folder of the repository a stage lies in, as seen from the stage's.
 */
export const repositoryFolder = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const up = yield* gitText(root, ['rev-parse', '--show-cdup'], GIT_DEADLINE).pipe(askGit(NEEDS_CHECKOUT));

  return path.resolve(root, up);
});
