import { Array, type Duration, Effect, Function, Match, Option, Predicate, Schema, Stream, String, Tuple } from 'effect';

import type { PR_GET_OPERATION, PR_LIST_OPERATION } from '#src/features/forge/model/forge-operations.ts';
import type { ForgeComment } from '#src/features/forge/model/forge-records.ts';
import { ghApi, ghReader, type GitHubConnection, repositoryFields } from '#src/features/github/api/gh-run.ts';
import {
  finishOf,
  type GqlComment,
  GqlPullRequestCommentsSchema,
  GqlPullRequestSchema,
  GqlSummarySchema,
  type GqlThread,
  GqlThreadCommentsSchema,
  GqlThreadsSchema,
  nextCursor,
  previousCursor,
  toPullRequest,
  toReviewThread,
  toSummary,
} from '#src/features/github/model/github-graphql.ts';
import { shownName } from '#src/shared/model/printed-text.ts';
import { ExternalNotFound } from '#src/shared/model/protocol-failures.ts';

/**
 * Where a GitHub forge works, with the marker of the comment that says a pull request is finished, if one is used.
 */
export interface GitHubForgeConfig {
  readonly finishMarker: Option.Option<string>;
  readonly host: Option.Option<string>;
  readonly repository: Option.Option<string>;
  readonly timeout: Duration.Duration;
}

/**
 * A GitHub forge's connection once its repository is resolved for a call, with its finish marker.
 */
export interface ForgeConnection extends GitHubConnection {
  readonly finishMarker: Option.Option<string>;
}

/**
 * The fields of a pull request `pr_list` reads.
 */
const SUMMARY_FIELDS = 'number url title state isDraft baseRefName headRefName headRefOid';

/**
 * The fields of a comment.
 */
const COMMENT_FIELDS = 'id author { login } body url createdAt';

/**
 * A page of 100 comments of a review thread, after the cursor `$after` when one is given.
 */
const THREAD_COMMENTS_PAGE = `pageInfo { hasNextPage endCursor } nodes { ${COMMENT_FIELDS} }`;

/**
 * A page of 100 review threads, each with its first 100 comments; the arguments choose the page.
 */
const threadsPage = (arguments_: string) => {
  return `reviewThreads(${arguments_}) { pageInfo { hasNextPage endCursor } nodes { id isResolved isOutdated path line comments(first: 100) { ${THREAD_COMMENTS_PAGE} } } }`;
};

/**
 * A page of 100 comments of a pull request, read back from the newest; the arguments choose the page.
 */
const commentsPage = (arguments_: string) => {
  return `comments(${arguments_}) { pageInfo { hasPreviousPage startCursor } nodes { ${COMMENT_FIELDS} } }`;
};

/**
 * The fields of a pull request `pr_get` reads: its summary, body and dates, its head commit's date, its first 100
 * review threads and its newest 100 comments, where the finish marker is looked for first; later pages follow.
 */
const PULL_REQUEST_FIELDS = `${SUMMARY_FIELDS} body author { login } isCrossRepository createdAt lastEditedAt commits(last: 1) { nodes { commit { committedDate } } } ${threadsPage('first: 100')} ${commentsPage('last: 100')}`;

/**
 * The query of one pull request by its number.
 */
const BY_NUMBER_QUERY = `query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${PULL_REQUEST_FIELDS} } } }`;

/**
 * The query of the newest pull request of a head branch.
 */
const BY_BRANCH_QUERY = `query($owner: String!, $name: String!, $branch: String!) { repository(owner: $owner, name: $name) { pullRequests(headRefName: $branch, first: 1, orderBy: {field: CREATED_AT, direction: DESC}) { nodes { ${PULL_REQUEST_FIELDS} } } } }`;

/**
 * The query of the newest pull requests in some states (all when none are given), of a head branch if one is given.
 */
const LIST_QUERY = `query($owner: String!, $name: String!, $states: [PullRequestState!], $head: String, $limit: Int!) { repository(owner: $owner, name: $name) { pullRequests(states: $states, headRefName: $head, first: $limit, orderBy: {field: CREATED_AT, direction: DESC}) { nodes { ${SUMMARY_FIELDS} } } } }`;

/**
 * The query of the first 100 review threads of a pull request.
 */
const THREADS_QUERY = `query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${threadsPage('first: 100')} } } }`;

/**
 * The query of the 100 review threads of a pull request after a cursor.
 */
const THREADS_AFTER_QUERY = `query($owner: String!, $name: String!, $number: Int!, $after: String!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${threadsPage('first: 100, after: $after')} } } }`;

/**
 * The query of the 100 comments of a review thread after a cursor.
 */
const THREAD_COMMENTS_QUERY = `query($id: ID!, $after: String!) { node(id: $id) { ... on PullRequestReviewThread { comments(first: 100, after: $after) { ${THREAD_COMMENTS_PAGE} } } } }`;

/**
 * The query of the 100 comments of a pull request before a cursor.
 */
const OLDER_COMMENTS_QUERY = `query($owner: String!, $name: String!, $number: Int!, $before: String!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${commentsPage('last: 100, before: $before')} } } }`;

/**
 * The answer of a GraphQL query of the repository, with the given fields.
 */
const repositoryAnswer = <Fields extends Schema.Struct.Fields>(fields: Fields) => {
  return Schema.Struct({
    data: Schema.Struct({
      repository: Schema.Struct(fields),
    }),
  });
};

/**
 * Reads the answer of the by-number query.
 */
const readByNumber = ghReader(
  repositoryAnswer({
    pullRequest: GqlPullRequestSchema,
  }),
);

/**
 * Reads the answer of the by-branch query.
 */
const readByBranch = ghReader(
  repositoryAnswer({
    pullRequests: Schema.Struct({
      nodes: Schema.Array(GqlPullRequestSchema),
    }),
  }),
);

/**
 * Reads the answer of the list query.
 */
const readList = ghReader(
  repositoryAnswer({
    pullRequests: Schema.Struct({
      nodes: Schema.Array(GqlSummarySchema),
    }),
  }),
);

/**
 * Reads the answer of the threads query.
 */
const readThreads = ghReader(
  repositoryAnswer({
    pullRequest: Schema.Struct({
      reviewThreads: GqlThreadsSchema,
    }),
  }),
);

/**
 * Reads the answer of the query of a review thread's comments.
 */
const readThreadComments = ghReader(
  Schema.Struct({
    data: Schema.Struct({
      node: Schema.Struct({
        comments: GqlThreadCommentsSchema,
      }),
    }),
  }),
);

/**
 * Reads the answer of the query of older comments.
 */
const readOlderComments = ghReader(
  repositoryAnswer({
    pullRequest: Schema.Struct({
      comments: GqlPullRequestCommentsSchema,
    }),
  }),
);

/**
 * A GraphQL request of the connection's repository with the given query and further fields.
 */
const graphql = (connection: GitHubConnection, query: string, ...fields: readonly string[]) => {
  return ghApi('graphql', '-f', `query=${query}`, ...repositoryFields(connection), ...fields);
};

/**
 * A pull request and the operation that reads it, by its number.
 */
interface PullRequestRead {
  readonly number: number;
  readonly operation: string;
}

/**
 * Every comment of a review thread: its first page, then each page after it.
 */
const threadComments = Effect.fn('threadComments')(function* (connection: GitHubConnection, read: PullRequestRead, thread: GqlThread) {
  const later = yield* Option.match(nextCursor(thread.comments.pageInfo), {
    onNone: () => {
      return Effect.succeed(Array.empty<GqlComment>());
    },
    onSome: (cursor) => {
      return Stream.paginate(cursor, (after) => {
        return Effect.map(readThreadComments(connection, read.operation, ghApi('graphql', '-f', `query=${THREAD_COMMENTS_QUERY}`, '-f', `id=${thread.id}`, '-f', `after=${after}`)), (answer) => {
          const page = answer.data.node.comments;

          return Tuple.make(page.nodes, nextCursor(page.pageInfo));
        });
      }).pipe(Stream.runCollect);
    },
  });

  return toReviewThread(thread, [...thread.comments.nodes, ...later]);
});

/**
 * Every review thread of a pull request with every one of its comments: the first page of threads, then each page
 * after it.
 */
const allThreads = Effect.fn('allThreads')(function* (connection: GitHubConnection, read: PullRequestRead, first: typeof GqlThreadsSchema.Type) {
  const later = yield* Option.match(nextCursor(first.pageInfo), {
    onNone: () => {
      return Effect.succeed(Array.empty<GqlThread>());
    },
    onSome: (cursor) => {
      return Stream.paginate(cursor, (after) => {
        return Effect.map(readThreads(connection, read.operation, graphql(connection, THREADS_AFTER_QUERY, '-F', `number=${read.number}`, '-f', `after=${after}`)), (answer) => {
          const page = answer.data.repository.pullRequest.reviewThreads;

          return Tuple.make(page.nodes, nextCursor(page.pageInfo));
        });
      }).pipe(Stream.runCollect);
    },
  });

  return yield* Effect.forEach(
    [...first.nodes, ...later],
    (thread) => {
      return threadComments(connection, read, thread);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The newest comment that carries the finish marker: in the given page, else in the pages before it, read one at a time
 * until one carries it; none without a marker.
 */
const finishComment = Effect.fn('finishComment')(function* (config: ForgeConnection, read: PullRequestRead, newest: typeof GqlPullRequestCommentsSchema.Type) {
  if (Option.isNone(config.finishMarker)) {
    return Option.none<ForgeComment>();
  }

  // The state is the cursor of the page to read, none for the newest page, which is already in hand.
  const finishes = Stream.paginate(Option.none<string>(), (cursor) => {
    const page = Option.match(cursor, {
      onNone: () => {
        return Effect.succeed(newest);
      },
      onSome: (before) => {
        return Effect.map(readOlderComments(config, read.operation, graphql(config, OLDER_COMMENTS_QUERY, '-F', `number=${read.number}`, '-f', `before=${before}`)), (answer) => {
          return answer.data.repository.pullRequest.comments;
        });
      },
    });

    return Effect.map(page, (comments) => {
      return Tuple.make(Option.toArray(finishOf(comments.nodes, config.finishMarker)), Option.map(previousCursor(comments), Option.some));
    });
  });

  return yield* Stream.runHead(finishes);
});

/**
 * A pull request as `pr_get` reads it from its first answer: every review thread, every comment of each, and its finish
 * comment, however many pages they take.
 */
const fullPullRequest = Effect.fn('fullPullRequest')(function* (config: ForgeConnection, pullRequest: typeof GqlPullRequestSchema.Type) {
  const read: PullRequestRead = {
    number: pullRequest.number,
    operation: 'pr_get',
  };

  const threads = yield* allThreads(config, read, pullRequest.reviewThreads);
  const finish = yield* finishComment(config, read, pullRequest.comments);

  return toPullRequest(pullRequest, {
    finish,
    threads,
  });
});

/**
 * The pull request of the given number.
 */
const pullRequestByNumber = Effect.fn('pullRequestByNumber')(function* (config: ForgeConnection, number: number) {
  const answer = yield* readByNumber(config, 'pr_get', graphql(config, BY_NUMBER_QUERY, '-F', `number=${number}`));

  return yield* fullPullRequest(config, answer.data.repository.pullRequest);
});

/**
 * The newest pull request of the given head branch; none is refused as `not_found`.
 */
const pullRequestByBranch = Effect.fn('pullRequestByBranch')(function* (config: ForgeConnection, branch: string) {
  const answer = yield* readByBranch(config, 'pr_get', graphql(config, BY_BRANCH_QUERY, '-f', `branch=${branch}`));

  const pullRequest = yield* Effect.fromOption(Array.head(answer.data.repository.pullRequests.nodes), () => {
    return ExternalNotFound.make({
      adapter: 'gh',
      message: `gh pr_get: not found: no pull request has the head ${shownName(branch)}`,
      operation: 'pr_get',
    });
  });

  return yield* fullPullRequest(config, pullRequest);
});

/**
 * `pr_get`: a pull request by its number or by its head branch.
 */
export const getPullRequest = (config: ForgeConnection, input: (typeof PR_GET_OPERATION.request.Type)['input']) => {
  if (Predicate.hasProperty(input, 'number')) {
    return pullRequestByNumber(config, input.number);
  }

  return pullRequestByBranch(config, input.branch);
};

/**
 * The `gh api graphql` fields of the states a list asks for: none for `all`.
 */
const stateFields = (state: (typeof PR_LIST_OPERATION.request.Type)['input']['state']) => {
  return Match.value(state).pipe(
    Match.when('all', Function.constant([])),
    Match.whenOr('closed', 'merged', 'open', (only) => {
      return ['-f', `states[]=${String.toUpperCase(only)}`];
    }),
    Match.exhaustive,
  );
};

/**
 * `pr_list`: the newest pull requests in a state, of a head branch if one is given.
 */
export const listPullRequests = Effect.fn('listPullRequests')(function* (config: ForgeConnection, input: (typeof PR_LIST_OPERATION.request.Type)['input']) {
  const headFields = Option.match(input.head, {
    onNone: Function.constant([]),
    onSome: (head) => {
      return ['-f', `head=${head}`];
    },
  });

  const answer = yield* readList(config, 'pr_list', graphql(config, LIST_QUERY, '-F', `limit=${input.limit}`, ...stateFields(input.state), ...headFields));

  return {
    pullRequests: Array.map(answer.data.repository.pullRequests.nodes, toSummary),
  };
});

/**
 * `pr_threads`: every review thread of a pull request, with every one of its comments, however many pages they take.
 */
export const pullRequestThreads = Effect.fn('pullRequestThreads')(function* (config: GitHubConnection, number: number) {
  const read: PullRequestRead = {
    number,
    operation: 'pr_threads',
  };

  const answer = yield* readThreads(config, read.operation, graphql(config, THREADS_QUERY, '-F', `number=${number}`));

  return {
    threads: yield* allThreads(config, read, answer.data.repository.pullRequest.reviewThreads),
  };
});
