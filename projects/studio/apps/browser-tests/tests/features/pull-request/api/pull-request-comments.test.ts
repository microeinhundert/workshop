import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Layer, Ref } from 'effect';

import { PullRequestComments, upsertComment } from '#src/features/pull-request/api/pull-request-comments.ts';

/**
 * The marker the comment under test is found by.
 */
const MARKER = '<!-- report -->';

/**
 * The account the report is posted with.
 */
const REPORTER = 'browser-tests-bot';

/**
 * The comments of one pull request in memory, starting from the given bodies written by a reviewer; the report's
 * own comments are the reporter's. Ids count from 1.
 */
const commentsLayer = (bodies: readonly string[]) => {
  return Layer.effect(
    PullRequestComments,
    Effect.gen(function* () {
      const comments = yield* Ref.make(
        Array.map(bodies, (body, index) => {
          return {
            author: 'reviewer',
            body,
            id: index + 1,
          };
        }),
      );

      return PullRequestComments.of({
        create: (_pullRequest, body) => {
          return Ref.update(comments, (existing) => {
            return [
              ...existing,
              {
                author: REPORTER,
                body,
                id: existing.length + 1,
              },
            ];
          });
        },
        list: () => {
          return Ref.get(comments);
        },
        reporter: Effect.succeed(REPORTER),
        update: (commentId, body) => {
          return Ref.update(
            comments,
            Array.map((comment) => {
              if (comment.id !== commentId) {
                return comment;
              }

              return {
                ...comment,
                body,
              };
            }),
          );
        },
      });
    }),
  );
};

/**
 * Runs a case on a pull request that starts with the given comments.
 */
const withComments = (existing: readonly string[]) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
    const comments = yield* Layer.build(commentsLayer(existing));

    return yield* Effect.provideContext(effect, comments);
  }, Effect.scoped);
};

/**
 * The bodies of the pull request's comments, in order.
 */
const bodies = Effect.gen(function* () {
  const pullRequestComments = yield* PullRequestComments;
  const listed = yield* pullRequestComments.list(1);

  return Array.map(listed, (comment) => {
    return comment.body;
  });
});

describe('Pull request comments', () => {
  it.effect('adds the comment when the pull request has none with the marker', () => {
    return Effect.gen(function* () {
      yield* upsertComment(1, MARKER, `${MARKER}\nfirst run`);

      const posted = yield* bodies;
      assert.deepStrictEqual(posted, ['A review remark.', `${MARKER}\nfirst run`]);
    }).pipe(withComments(['A review remark.']));
  });

  it.effect('replaces the comment of an earlier run and leaves no duplicate', () => {
    return Effect.gen(function* () {
      yield* upsertComment(1, MARKER, `${MARKER}\nfirst run`);

      yield* upsertComment(1, MARKER, `${MARKER}\nsecond run`);

      const posted = yield* bodies;
      assert.deepStrictEqual(posted, ['A review remark.', `${MARKER}\nsecond run`]);
    }).pipe(withComments(['A review remark.']));
  });

  it.effect('leaves a comment that only mentions the marker untouched', () => {
    return Effect.gen(function* () {
      yield* upsertComment(1, MARKER, `${MARKER}\nreport`);

      const posted = yield* bodies;
      assert.deepStrictEqual(posted, [`See ${MARKER} above.`, `${MARKER}\nreport`]);
    }).pipe(withComments([`See ${MARKER} above.`]));
  });

  it.effect("adds its own comment instead of taking over someone else's comment with the marker", () => {
    return Effect.gen(function* () {
      yield* upsertComment(1, MARKER, `${MARKER}\nreport`);

      const posted = yield* bodies;
      assert.deepStrictEqual(posted, [`${MARKER}\nplanted`, `${MARKER}\nreport`]);
    }).pipe(withComments([`${MARKER}\nplanted`]));
  });
});
