import { ToolFailed } from '@microeinhundert/effect-kit';
import { originUrl, parseRepositorySlug, repositorySlugText } from '@microeinhundert/git';
import { Duration, Effect, Option, pipe } from 'effect';

/**
 * How long git may take to name a remote.
 */
const GIT_DEADLINE = Duration.seconds(10);

/**
 * The repository on GitHub a working copy was cloned from, as `owner/name`.
 * A cloud session's remote is a proxy whose address ends in both too.
 */
export const repositoryOf = Effect.fnUntraced(function* (root: string) {
  const url = yield* originUrl(root, GIT_DEADLINE).pipe(
    Effect.mapError(({ message }) => {
      return ToolFailed.make({
        message: 'The remote `origin` could not be read, so its repository on GitHub is unknown.',
        output: message,
      });
    }),
  );

  const slug = pipe(url, Option.flatMap(parseRepositorySlug), Option.map(repositorySlugText));

  if (Option.isNone(slug)) {
    return yield* ToolFailed.make({
      message: 'The remote `origin` names no repository on GitHub.',
      output: '',
    });
  }

  return slug.value;
});
