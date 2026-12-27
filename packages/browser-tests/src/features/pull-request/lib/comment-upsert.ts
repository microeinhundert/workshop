import { Array, Effect, Option, pipe, String } from 'effect';

import { PullRequestComments } from '#src/features/pull-request/api/github-pull-request-comments.ts';

/**
 * Posts the comment a marker identifies, keeping it the only one: the first comment of the pull request that the
 * reporting account wrote and whose body starts with the marker is replaced; without one, a new comment is added.
 * Another account's comment that starts with the marker is never taken over. The body must start with the marker.
 */
export const upsertComment = Effect.fn('upsertComment')(function* (pullRequest: number, marker: string, body: string) {
  const pullRequestComments = yield* PullRequestComments;
  const reporter = yield* pullRequestComments.reporter;
  const existing = yield* pullRequestComments.list(pullRequest);

  const marked = Array.findFirst(existing, (comment) => {
    return comment.author === reporter && pipe(comment.body, String.startsWith(marker));
  });

  yield* Option.match(marked, {
    onNone: () => {
      return pullRequestComments.create(pullRequest, body);
    },
    onSome: (comment) => {
      return pullRequestComments.update(comment.id, body);
    },
  });
});
