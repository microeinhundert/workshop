import { Array, DateTime, Duration, Effect, pipe, Schema, String } from 'effect';

import { ghApi, ghReader, repositoryFields } from '#src/features/github/api/gh-run.ts';
import { requireIssueNumber } from '#src/features/github/api/github-issue-reads.ts';
import type { GitHubIssuesConfig } from '#src/features/github/model/github-config.ts';
import type { CHILDREN_OPERATION, FIND_RECENT_OPERATION } from '#src/features/tracker/model/tracker-board-operations.ts';
import type { COUNT_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { callFailureFields, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';

/**
 * The query of how many sub-issues an issue has.
 */
const SUB_ISSUES_QUERY = 'query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { issue(number: $number) { number subIssues { totalCount } } } }';

/**
 * Reads how many issues GitHub's issue search matches.
 */
const readCount = ghReader(
  Schema.Struct({
    total_count: Schema.Int,
  }),
);

/**
 * Reads the sub-issue count of an issue.
 */
const readSubIssues = ghReader(
  Schema.Struct({
    data: Schema.Struct({
      repository: Schema.Struct({
        issue: Schema.Struct({
          number: Schema.Int,
          subIssues: Schema.Struct({
            totalCount: Schema.Int,
          }),
        }),
      }),
    }),
  }),
);

/**
 * Reads the issues of a search with their titles and links.
 */
const readTitles = ghReader(
  Schema.Struct({
    items: Schema.Array(
      Schema.Struct({
        html_url: Schema.String,
        number: Schema.Int,
        title: Schema.String,
      }),
    ),
  }),
);

/**
 * The most issues `find_recent` reads, one page of GitHub's search.
 */
const RECENT_LIMIT = 100;

/**
 * `count`: how many of the repository's issues match a GitHub search query, the search's own total.
 */
export const countIssues = Effect.fn('countIssues')(function* (config: GitHubIssuesConfig, input: (typeof COUNT_OPERATION.request.Type)['input']) {
  const answer = yield* readCount(config, 'count', ghApi('search/issues', '-X', 'GET', '-f', `q=repo:${config.repository} is:issue ${input.query}`, '-f', 'per_page=1'));

  return {
    count: answer.total_count,
  };
});

/**
 * `children`: which of the issues have sub-issues, one query each, in the order given.
 */
export const issueChildren = Effect.fn('issueChildren')(function* (config: GitHubIssuesConfig, input: (typeof CHILDREN_OPERATION.request.Type)['input']) {
  const parents = yield* Effect.forEach(
    input.keys,
    Effect.fnUntraced(function* (key) {
      const number = yield* requireIssueNumber('children', key);
      const answer = yield* readSubIssues(config, 'children', ghApi('graphql', '-f', `query=${SUB_ISSUES_QUERY}`, ...repositoryFields(config), '-F', `number=${number}`));

      if (answer.data.repository.issue.subIssues.totalCount === 0) {
        return [];
      }

      return [key];
    }),
    {
      concurrency: 1,
    },
  );

  return {
    parents: Array.flatten(parents),
  };
});

/**
 * `find_recent`: the repository's issues created within the last minutes whose title is exactly the given one, oldest
 * first. GitHub's search matches words, and cannot quote a double quote, so the titles are compared again here.
 */
export const findRecentIssues = Effect.fn('findRecentIssues')(function* (config: GitHubIssuesConfig, input: (typeof FIND_RECENT_OPERATION.request.Type)['input']) {
  const now = yield* DateTime.now;
  const since = pipe(now, DateTime.subtractDuration(Duration.minutes(input.sinceMinutes)), DateTime.formatIso);
  const words = pipe(input.title, String.replaceAll('"', ' '));

  const answer = yield* readTitles(config, 'find_recent', ghApi('search/issues', '-X', 'GET', '-f', `q=repo:${config.repository} is:issue in:title "${words}" created:>=${since}`, '-f', 'sort=created', '-f', 'order=asc', '-f', `per_page=${RECENT_LIMIT}`));

  const found = Array.filter(answer.items, (item) => {
    return item.title === input.title;
  });

  return {
    issues: Array.map(found, (item) => {
      return {
        key: `${item.number}`,
        title: item.title,
        url: item.html_url,
      };
    }),
  };
});

/**
 * The refusal of an operation GitHub Issues has no counterpart for,
 * since it has no board: `rank`, `active_sprint` and `fields`.
 */
export const boardUnsupported = (operation: string) => {
  return Effect.fail(ExternalUnsupported.make(callFailureFields('gh', operation, 'unsupported: GitHub Issues has no board, sprints or custom fields')));
};
