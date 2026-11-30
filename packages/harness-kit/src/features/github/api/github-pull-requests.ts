import { Array, Effect, Function, Match, Option, Predicate, Schema, String } from 'effect';

import type { PR_GET_OPERATION, PR_LIST_OPERATION } from '#src/features/forge/model/forge-operations.ts';
import { ghApi, ghReader, type GitHubConnection, repositoryFields } from '#src/features/github/api/gh-run.ts';
import { GqlPullRequestSchema, GqlSummarySchema, GqlThreadsSchema, toPullRequest, toSummary, toThreads } from '#src/features/github/model/github-graphql.ts';
import { ExternalNotFound } from '#src/shared/model/protocol-failures.ts';

/**
 * Where a GitHub forge works, with the marker of the comment that says a pull request is finished, if one is used.
 */
export interface GitHubForgeConfig extends GitHubConnection {
  readonly finishMarker: Option.Option<string>;
}

/**
 * The fields of a pull request `pr_list` reads.
 */
const SUMMARY_FIELDS = 'number url title state isDraft baseRefName headRefName headRefOid';

/**
 * The review threads of a pull request, the first 100 with their first 100 comments each.
 */
const THREAD_FIELDS = 'reviewThreads(first: 100) { nodes { id isResolved isOutdated path line comments(first: 100) { nodes { id author { login } body url createdAt } } } }';

/**
 * The fields of a pull request `pr_get` reads: its summary, body and dates, its head commit's date, its review threads
 * and its last 100 comments, where the finish marker is looked for.
 */
const PULL_REQUEST_FIELDS = `${SUMMARY_FIELDS} body author { login } isCrossRepository createdAt lastEditedAt commits(last: 1) { nodes { commit { committedDate } } } ${THREAD_FIELDS} comments(last: 100) { nodes { id author { login } body url createdAt } }`;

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
 * The query of the review threads of a pull request.
 */
const THREADS_QUERY = `query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${THREAD_FIELDS} } } }`;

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
 * A GraphQL request of the connection's repository with the given query and further fields.
 */
const graphql = (connection: GitHubConnection, query: string, ...fields: readonly string[]) => {
  return ghApi('graphql', '-f', `query=${query}`, ...repositoryFields(connection), ...fields);
};

/**
 * The pull request of the given number.
 */
const pullRequestByNumber = Effect.fn('pullRequestByNumber')(function* (config: GitHubForgeConfig, number: number) {
  const answer = yield* readByNumber(config, 'pr_get', graphql(config, BY_NUMBER_QUERY, '-F', `number=${number}`));

  return toPullRequest(answer.data.repository.pullRequest, config.finishMarker);
});

/**
 * The newest pull request of the given head branch; none is refused as `not_found`.
 */
const pullRequestByBranch = Effect.fn('pullRequestByBranch')(function* (config: GitHubForgeConfig, branch: string) {
  const answer = yield* readByBranch(config, 'pr_get', graphql(config, BY_BRANCH_QUERY, '-f', `branch=${branch}`));

  const pullRequest = yield* Array.head(answer.data.repository.pullRequests.nodes).pipe(
    Effect.fromOption,
    Effect.mapError(() => {
      return ExternalNotFound.make({
        executable: 'gh',
        message: `gh pr_get: not found: no pull request has the head ${branch}`,
        operation: 'pr_get',
      });
    }),
  );

  return toPullRequest(pullRequest, config.finishMarker);
});

/**
 * `pr_get`: a pull request by its number or by its head branch.
 */
export const getPullRequest = (config: GitHubForgeConfig, input: (typeof PR_GET_OPERATION.request.Type)['input']) => {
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
    Match.orElse((only) => {
      return ['-f', `states[]=${String.toUpperCase(only)}`];
    }),
  );
};

/**
 * `pr_list`: the newest pull requests in a state, of a head branch if one is given.
 */
export const listPullRequests = Effect.fn('listPullRequests')(function* (config: GitHubForgeConfig, input: (typeof PR_LIST_OPERATION.request.Type)['input']) {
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
 * `pr_threads`: the review threads of a pull request.
 */
export const pullRequestThreads = Effect.fn('pullRequestThreads')(function* (config: GitHubConnection, number: number) {
  const answer = yield* readThreads(config, 'pr_threads', graphql(config, THREADS_QUERY, '-F', `number=${number}`));

  return {
    threads: toThreads(answer.data.repository.pullRequest.reviewThreads),
  };
});
