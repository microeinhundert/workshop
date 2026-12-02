import { Array, Effect, Number, Option, pipe, Schema, String } from 'effect';

import { ghApi, ghReader, type GitHubConnection, invalidInput, repositoryFields } from '#src/features/github/api/gh-run.ts';
import { type GitHubIssueStatus, issueNumber, statusOf } from '#src/features/github/model/github-issue-status.ts';
import type { SEARCH_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { AccountIdSchema, type IssueComment, type IssueDetails, type IssueLink, LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';

/**
 * Where a GitHub Issues tracker works, with the statuses it reads from issue states and labels and the MCP tools that
 * count as writes to it.
 */
export interface GitHubIssuesConfig extends GitHubConnection {
  readonly mcpWriteTools: readonly string[];
  readonly statuses: readonly GitHubIssueStatus[];
}

/**
 * The most results GitHub's search returns for one query, over every page.
 */
const SEARCH_RESULTS_LIMIT = 1000;

/**
 * The query of one issue: its fields, its type, first assignee and labels, its parent and its sub-issues, and the issues
 * it blocks and is blocked by (GitHub's issue dependencies).
 */
const ISSUE_QUERY =
  'query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { issue(number: $number) { number title body state issueType { name } assignees(first: 1) { nodes { login name } } labels(first: 100) { nodes { name } } parent { number } subIssues(first: 100) { nodes { number } } blockedBy(first: 100) { nodes { number } } blocking(first: 100) { nodes { number } } } } }';

/**
 * A list of nodes of GitHub's GraphQL API.
 */
const nodesOf = <Node extends Schema.Top>(node: Node) => {
  return Schema.Struct({
    nodes: Schema.Array(node),
  });
};

/**
 * The number of an issue GitHub's GraphQL API names.
 */
const IssueRefSchema = Schema.Struct({
  number: Schema.Int,
});

/**
 * An issue as GitHub's GraphQL API reads it for `get_issue`.
 */
const GqlIssueSchema = Schema.Struct({
  assignees: nodesOf(
    Schema.Struct({
      login: Schema.String,
      name: Schema.NullOr(Schema.String),
    }),
  ),
  blockedBy: nodesOf(IssueRefSchema),
  blocking: nodesOf(IssueRefSchema),
  body: Schema.String,
  issueType: Schema.NullOr(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
  labels: nodesOf(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
  number: Schema.Int,
  parent: Schema.NullOr(IssueRefSchema),
  state: Schema.Literals(['CLOSED', 'OPEN']),
  subIssues: nodesOf(IssueRefSchema),
  title: Schema.String,
});

/**
 * Reads the answer of the issue query.
 */
const readIssue = ghReader(
  Schema.Struct({
    data: Schema.Struct({
      repository: Schema.Struct({
        issue: GqlIssueSchema,
      }),
    }),
  }),
);

/**
 * Reads one page of GitHub's issue search.
 */
const readSearch = ghReader(
  Schema.Struct({
    items: Schema.Array(IssueRefSchema),
    total_count: Schema.Int,
  }),
);

/**
 * The link that makes the issue `child` a sub-issue of the issue `parent`; its id names both.
 */
export const parentLink = (child: number, parent: number): IssueLink => {
  return {
    from: `${child}`,
    id: LinkIdSchema.make(`parent:${child}:${parent}`),
    to: `${parent}`,
    type: 'parent',
  };
};

/**
 * The link that says the issue `blocker` blocks the issue `blocked` (a GitHub issue dependency); its id names both.
 */
export const blocksLink = (blocker: number, blocked: number): IssueLink => {
  return {
    from: `${blocker}`,
    id: LinkIdSchema.make(`blocks:${blocker}:${blocked}`),
    to: `${blocked}`,
    type: 'blocks',
  };
};

/**
 * The number of the issue a key names, or the refusal of a key that names none.
 */
export const requireIssueNumber = (operation: string, key: string) => {
  return Effect.fromOption(issueNumber(key)).pipe(
    Effect.mapError(() => {
      return invalidInput(operation, `${key} is not a GitHub issue number`);
    }),
  );
};

/**
 * An issue as GitHub's GraphQL API reads it.
 */
type GqlIssue = typeof GqlIssueSchema.Type;

/**
 * The links of an issue: `parent` links to its parent and from its sub-issues, then `blocks` links to the issues it
 * blocks and from the issues that block it.
 */
const issueLinks = (issue: GqlIssue) => {
  const parentLinks = pipe(
    Option.fromNullOr(issue.parent),
    Option.map((found) => {
      return parentLink(issue.number, found.number);
    }),
    Option.toArray,
  );

  const childLinks = Array.map(issue.subIssues.nodes, (child) => {
    return parentLink(child.number, issue.number);
  });

  const blockingLinks = Array.map(issue.blocking.nodes, (blocked) => {
    return blocksLink(issue.number, blocked.number);
  });

  const blockedByLinks = Array.map(issue.blockedBy.nodes, (blocker) => {
    return blocksLink(blocker.number, issue.number);
  });

  return [...parentLinks, ...childLinks, ...blockingLinks, ...blockedByLinks];
};

/**
 * An issue as `get_issue` reads it: its status read from its state and labels, its parent and sub-issues as `parent`
 * links, its dependencies as `blocks` links, and its type at level 0, since GitHub's issue types have no hierarchy.
 */
const toIssueDetails = (statuses: readonly GitHubIssueStatus[], issue: GqlIssue): IssueDetails => {
  return {
    assignee: Option.map(Array.head(issue.assignees.nodes), (account) => {
      return {
        accountId: AccountIdSchema.make(account.login),
        name: account.name ?? account.login,
      };
    }),
    descriptionMd: issue.body,
    key: `${issue.number}`,
    links: issueLinks(issue),
    parent: Option.map(Option.fromNullOr(issue.parent), (found) => {
      return `${found.number}`;
    }),
    status: statusOf(
      statuses,
      String.toLowerCase(issue.state),
      Array.map(issue.labels.nodes, (label) => {
        return label.name;
      }),
    ),
    title: issue.title,
    type: Option.map(Option.fromNullOr(issue.issueType), (type) => {
      return {
        level: 0,
        name: type.name,
      };
    }),
  };
};

/**
 * `get_issue`: one issue of the repository. GitHub has no fields of its own beyond these, so `fields` reads nothing
 * more.
 */
export const getIssue = Effect.fn('getIssue')(function* (config: GitHubIssuesConfig, key: string) {
  const number = yield* requireIssueNumber('get_issue', key);
  const answer = yield* readIssue(config, 'get_issue', ghApi('graphql', '-f', `query=${ISSUE_QUERY}`, ...repositoryFields(config), '-F', `number=${number}`));

  return toIssueDetails(config.statuses, answer.data.repository.issue);
});

/**
 * A comment on an issue as GitHub's REST API lists it: its author (`null` for a deleted account), its Markdown text and
 * when it was written.
 */
const RestIssueCommentSchema = Schema.Struct({
  body: Schema.String,
  created_at: Schema.DateTimeUtcFromString,
  user: Schema.NullOr(
    Schema.Struct({
      login: Schema.String,
    }),
  ),
});

/**
 * Reads every page of the comments on an issue, as `gh api --paginate --slurp` prints them.
 */
const readComments = ghReader(RestIssueCommentSchema.pipe(Schema.Array, Schema.Array));

/**
 * A comment on an issue as `get_comments` reads it: GitHub's REST API names its author by login alone, which serves as
 * the name too, and its text is Markdown already.
 */
const toIssueComment = (comment: typeof RestIssueCommentSchema.Type): IssueComment => {
  return {
    author: Option.map(Option.fromNullOr(comment.user), (user) => {
      return {
        accountId: AccountIdSchema.make(user.login),
        name: user.login,
      };
    }),
    bodyMd: comment.body,
    createdAt: comment.created_at,
  };
};

/**
 * `get_comments`: every comment on an issue of the repository, oldest first, every page of them.
 */
export const getComments = Effect.fn('getComments')(function* (config: GitHubConnection, key: string) {
  const number = yield* requireIssueNumber('get_comments', key);
  const pages = yield* readComments(config, 'get_comments', ghApi(`repos/${config.repository}/issues/${number}/comments`, '--paginate', '--slurp'));

  return {
    comments: Array.map(Array.flatten(pages), toIssueComment),
  };
});

/**
 * `search`: one page of the repository's issues that match a GitHub search query; the cursor is the page number.
 */
export const searchIssues = Effect.fn('searchIssues')(function* (config: GitHubConnection, input: (typeof SEARCH_OPERATION.request.Type)['input']) {
  const page = yield* Option.match(input.cursor, {
    onNone: () => {
      return Effect.succeed(1);
    },
    onSome: (cursor) => {
      return Effect.fromOption(issueNumber(cursor)).pipe(
        Effect.mapError(() => {
          return invalidInput('search', `${cursor} is not a page of GitHub's search`);
        }),
      );
    },
  });

  const answer = yield* readSearch(config, 'search', ghApi('search/issues', '-X', 'GET', '-f', `q=repo:${config.repository} is:issue ${input.query}`, '-f', `per_page=${input.limit}`, '-f', `page=${page}`));
  const seen = page * input.limit;
  const more = Array.isReadonlyArrayNonEmpty(answer.items) && seen < Number.min(answer.total_count, SEARCH_RESULTS_LIMIT);

  return {
    issues: Array.map(answer.items, (item) => {
      return {
        key: `${item.number}`,
      };
    }),
    nextCursor: more ? Option.some(`${page + 1}`) : Option.none(),
  };
});
