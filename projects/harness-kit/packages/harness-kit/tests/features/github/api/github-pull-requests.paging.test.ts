import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Option, type Schema } from 'effect';

import type { ReviewThread } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import { FINISH_MARKER, GQL_PULL_REQUEST, gqlComment, LAST_PAGE } from '#tests/helpers/github-graphql-answers.ts';
import { type GhCall, ghJson, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub forge of a stand-in repository, with a finish marker.
 */
const FORGE = gitHubForge({
  finishMarker: Option.some(FINISH_MARKER),
  host: Option.none(),
  repository: Option.some('acme/app'),
  timeout: Duration.seconds(5),
});

/**
 * A review thread as GitHub's GraphQL API answers it, with the given comments and their page information.
 */
const gqlThread = (id: string, comments: Schema.Json) => {
  return {
    comments,
    id,
    isOutdated: false,
    isResolved: false,
    line: 1,
    path: 'src/app.ts',
  };
};

/**
 * The first page of review threads: `thread-1`, with more comments after its first, and more threads after it.
 */
const FIRST_THREADS = {
  nodes: [
    gqlThread('thread-1', {
      nodes: [gqlComment('c1', 'Rename this.')],
      pageInfo: {
        endCursor: 'comments-1',
        hasNextPage: true,
      },
    }),
  ],
  pageInfo: {
    endCursor: 'threads-1',
    hasNextPage: true,
  },
};

/**
 * Whether a `gh` call carries the given field.
 */
const carries = (call: GhCall, field: string) => {
  return Array.contains(call.args, field);
};

/**
 * A `gh` that answers the first page of threads (inside the pull request, or alone), the second page of threads after
 * `threads-1`, the second page of `thread-1`'s comments after `comments-1`, and the older comments before `older-1`,
 * which carry the finish marker and have older ones before them still.
 */
const pagingGh = (pullRequest: Schema.Json) => {
  return (call: GhCall) => {
    if (carries(call, 'after=threads-1')) {
      return ghJson({
        data: {
          repository: {
            pullRequest: {
              reviewThreads: {
                nodes: [
                  gqlThread('thread-2', {
                    nodes: [],
                    pageInfo: LAST_PAGE,
                  }),
                ],
                pageInfo: LAST_PAGE,
              },
            },
          },
        },
      });
    }

    if (carries(call, 'after=comments-1')) {
      return ghJson({
        data: {
          node: {
            comments: {
              nodes: [gqlComment('c9', 'Done.')],
              pageInfo: LAST_PAGE,
            },
          },
        },
      });
    }

    if (carries(call, 'before=older-1')) {
      return ghJson({
        data: {
          repository: {
            pullRequest: {
              comments: {
                nodes: [gqlComment('c0', `${FINISH_MARKER} ready`)],
                pageInfo: {
                  hasPreviousPage: true,
                  startCursor: 'older-2',
                },
              },
            },
          },
        },
      });
    }

    return ghJson({
      data: {
        repository: {
          pullRequest,
        },
      },
    });
  };
};

/**
 * The ids of the threads read, each with the ids of its comments.
 */
const threadIds = (threads: readonly ReviewThread[]) => {
  return Array.map(threads, (thread) => {
    return [
      thread.id,
      Array.map(thread.comments, (comment) => {
        return comment.id;
      }),
    ];
  });
};

describe('GitHub pull request paging', () => {
  it.effect('reads review threads past the first 100, and a thread’s comments past its first 100', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* runOnScriptedGh(
        pagingGh({
          reviewThreads: FIRST_THREADS,
        }),
        FORGE,
        Forge.use((forge) => {
          return forge.prThreads({
            number: 7,
          });
        }),
      );

      assert.deepStrictEqual(threadIds(result.threads), [
        ['thread-1', ['c1', 'c9']],
        ['thread-2', []],
      ]);
      assert.isTrue(
        Array.some(calls, (call) => {
          return carries(call, 'id=thread-1');
        }),
      );
    });
  });

  it.effect('pr_get pages its review threads, and looks for the finish comment before the newest 100 comments, no further than it', () => {
    return Effect.gen(function* () {
      const { calls, result } = yield* runOnScriptedGh(
        pagingGh({
          ...GQL_PULL_REQUEST,
          comments: {
            nodes: [gqlComment('c5', 'Thanks.')],
            pageInfo: {
              hasPreviousPage: true,
              startCursor: 'older-1',
            },
          },
          reviewThreads: FIRST_THREADS,
        }),
        FORGE,
        Forge.use((forge) => {
          return forge.prGet({
            number: 7,
          });
        }),
      );

      assert.deepStrictEqual(threadIds(result.threads), [
        ['thread-1', ['c1', 'c9']],
        ['thread-2', []],
      ]);
      assert.deepStrictEqual(
        Option.map(result.finish, (comment) => {
          return comment.id;
        }),
        Option.some('c0'),
      );
      assert.isFalse(
        Array.some(calls, (call) => {
          return carries(call, 'before=older-2');
        }),
      );
    });
  });
});
