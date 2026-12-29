import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Number, Option, Record, Schema } from 'effect';

/**
 * What the stand-in GitHub knows of one issue of `acme/shop`.
 */
export interface FakeIssue {
  readonly assignee: boolean;
  readonly body: string;
  readonly labels: readonly string[];
  readonly title: string;
}

/**
 * What the stand-in GitHub knows of one pull request of `acme/shop`.
 */
export interface FakePullRequest {
  readonly draft: boolean;
  readonly number: number;
}

/**
 * The stand-in GitHub's world: its pull requests by head branch and its issues by number.
 */
export interface FakeWorld {
  readonly issues: { readonly [Issue in string]: FakeIssue };
  readonly pullRequests: { readonly [Branch in string]: FakePullRequest };
}

/**
 * The pages of a list of GitHub's GraphQL API with nothing in them, read forward and read backward.
 */
const NO_THREADS = {
  nodes: [],
  pageInfo: {
    endCursor: null,
    hasNextPage: false,
  },
};

/**
 * The comments of a pull request with none in them.
 */
const NO_COMMENTS = {
  nodes: [],
  pageInfo: {
    hasPreviousPage: false,
    startCursor: null,
  },
};

/**
 * A list of GitHub's GraphQL API with the given nodes.
 */
const nodes = (list: readonly Schema.Json[]) => {
  return {
    nodes: list,
  };
};

/**
 * A pull request as GitHub's GraphQL API answers it, open, with no review thread and no comment.
 */
const graphqlPullRequest = (head: string, pullRequest: FakePullRequest): Schema.Json => {
  return {
    author: null,
    baseRefName: 'main',
    body: 'Closes the issue.',
    comments: NO_COMMENTS,
    commits: nodes([]),
    createdAt: '2026-12-01T10:00:00Z',
    headRefName: head,
    headRefOid: 'abc1234def',
    isCrossRepository: false,
    isDraft: pullRequest.draft,
    lastEditedAt: null,
    number: pullRequest.number,
    reviewThreads: NO_THREADS,
    state: 'OPEN',
    title: 'Add the docs',
    url: `https://github.com/acme/shop/pull/${pullRequest.number}`,
  };
};

/**
 * The account an assigned issue is assigned to.
 */
const OWNER = {
  login: 'ada',
  name: 'Ada',
};

/**
 * An issue as GitHub's GraphQL API answers it: open, with the given labels and an assignee if it has one.
 */
const graphqlIssue = (number: string, issue: FakeIssue): Schema.Json => {
  return {
    assignees: nodes(issue.assignee ? [OWNER] : []),
    blockedBy: nodes([]),
    blocking: nodes([]),
    body: issue.body,
    issueType: null,
    labels: nodes(
      Array.map(issue.labels, (name) => {
        return {
          name,
        };
      }),
    ),
    number: Option.getOrThrow(Number.parse(number)),
    parent: null,
    state: 'OPEN',
    subIssues: nodes([]),
    title: issue.title,
  };
};

/**
 * The world as the stand-in `gh` answers from it: the pull requests by head
 * branch and the issues by number, in the shape of GitHub's GraphQL API.
 */
const graphqlWorld = (world: FakeWorld): Schema.Json => {
  return {
    issues: Record.map(world.issues, (issue, number) => {
      return graphqlIssue(number, issue);
    }),
    pullRequests: Record.map(world.pullRequests, (pullRequest, head) => {
      return graphqlPullRequest(head, pullRequest);
    }),
  };
};

/**
 * Writes a JSON value as text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The program of the stand-in `gh` below its `world`: it answers the calls harness-kit's GitHub adapters make for a
 * pull request of a head branch (`pr_get`) and an issue (`get_issue`) from the world, and for `harness-kit tracker`
 * through the REST API: a search that counts matches every issue, one by title finds none, a new issue is number 143
 * and every other write succeeds. It fails every other call.
 */
const ANSWERS = unindent`
    const args = process.argv.slice(2);
    const field = (name) => args.find((arg) => arg.startsWith(name + '='))?.slice(name.length + 1) ?? '';
    const query = field('query');
    const print = (value) => process.stdout.write(JSON.stringify(value));
    const answer = (repository) => print({ data: { repository } });
    const path = args.find((arg) => /^(?:repos|search)\\//.test(arg)) ?? '';
    const number = /\\/issues\\/([0-9]+)$/.exec(path)?.[1];
    const isWrite = args.includes('-X') && args[args.indexOf('-X') + 1] !== 'GET';
    const issueOf = (id) => ({ html_url: 'https://github.com/acme/shop/issues/' + id, id: Number(id), labels: [], number: Number(id), state: 'open' });

    if (query.includes('pullRequests(headRefName: $branch')) {
      const found = world.pullRequests[field('branch')];
      answer({ pullRequests: { nodes: found ? [found] : [] } });
    } else if (query.includes('pullRequest(number: $number)')) {
      answer({ pullRequest: Object.values(world.pullRequests).find((found) => String(found.number) === field('number')) ?? null });
    } else if (query.includes('issue(number: $number)')) {
      answer({ issue: world.issues[field('number')] });
    } else if (args[1] === 'user') {
      print({ login: 'ada', name: 'Ada' });
    } else if (path === 'search/issues') {
      print(field('q').includes('in:title') ? { items: [] } : { total_count: Object.keys(world.issues).length });
    } else if (path.endsWith('/comments')) {
      print([[{ body: 'The design is in the wiki.', created_at: '2026-12-01T09:30:00Z', id: 1, user: { login: 'ada' } }]]);
    } else if (isWrite && path.endsWith('/issues')) {
      print(issueOf(143));
    } else if (isWrite) {
      print({});
    } else if (number !== undefined) {
      print(issueOf(number));
    } else {
      process.stderr.write('The stand-in gh does not answer: ' + args.join(' '));
      process.exit(1);
    }
`;

/**
 * The text of a stand-in `gh` that answers from the given world.
 */
export const fakeGh = Effect.fn('fakeGh')(function* (world: FakeWorld) {
  const worldText = yield* encodeJson(graphqlWorld(world));

  return `#!/usr/bin/env node\nconst world = ${worldText};\n${ANSWERS}`;
});
