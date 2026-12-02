import { type Schema, Struct } from 'effect';

import { ghJson } from '#tests/helpers/scripted-gh.ts';

/**
 * The marker of a finish comment.
 */
export const FINISH_MARKER = '<!-- finished -->';

/**
 * The page information of a list's last page, as GitHub's GraphQL API answers it when paging forward.
 */
export const LAST_PAGE = {
  endCursor: null,
  hasNextPage: false,
};

/**
 * The page information of a list's first page, as GitHub's GraphQL API answers it when paging backward.
 */
export const FIRST_PAGE = {
  hasPreviousPage: false,
  startCursor: null,
};

/**
 * A comment as GitHub's GraphQL API answers it.
 */
export const gqlComment = (id: string, body: string) => {
  return {
    author: {
      login: 'reviewer',
    },
    body,
    createdAt: '2026-11-02T10:00:00Z',
    id,
    url: `https://github.com/acme/app/pull/7#${id}`,
  };
};

/**
 * The review threads of the stand-in pull request, as GitHub's GraphQL API answers them.
 */
export const GQL_THREADS = {
  nodes: [
    {
      comments: {
        nodes: [gqlComment('c1', 'Rename this.')],
        pageInfo: LAST_PAGE,
      },
      id: 'thread-1',
      isOutdated: false,
      isResolved: false,
      line: 3,
      path: 'src/app.ts',
    },
    {
      comments: {
        nodes: [],
        pageInfo: LAST_PAGE,
      },
      id: 'thread-2',
      isOutdated: true,
      isResolved: true,
      line: null,
      path: 'README.md',
    },
  ],
  pageInfo: LAST_PAGE,
};

/**
 * The stand-in pull request as GitHub's GraphQL API answers it.
 */
export const GQL_PULL_REQUEST = {
  author: null,
  baseRefName: 'main',
  body: 'Adds the thing.',
  comments: {
    nodes: [gqlComment('c2', `${FINISH_MARKER}\nready`), gqlComment('c3', 'Thanks.')],
    pageInfo: FIRST_PAGE,
  },
  commits: {
    nodes: [
      {
        commit: {
          committedDate: '2026-11-03T09:00:00Z',
        },
      },
    ],
  },
  createdAt: '2026-11-01T08:00:00Z',
  headRefName: 'feature/t-1-thing',
  headRefOid: 'abc1234def',
  isCrossRepository: false,
  isDraft: true,
  lastEditedAt: null,
  number: 7,
  reviewThreads: GQL_THREADS,
  state: 'OPEN',
  title: 'Add the thing',
  url: 'https://github.com/acme/app/pull/7',
};

/**
 * Issue #12 as GitHub's GraphQL API answers it: open, without labels, links or assignees.
 */
const GQL_ISSUE = {
  assignees: {
    nodes: [],
  },
  blockedBy: {
    nodes: [],
  },
  blocking: {
    nodes: [],
  },
  body: 'Steps to reproduce.',
  issueType: null,
  labels: {
    nodes: [],
  },
  number: 12,
  parent: null,
  state: 'OPEN',
  subIssues: {
    nodes: [],
  },
  title: 'Flaky test',
};

/**
 * An issue as GitHub's GraphQL API answers it, with the given changes.
 */
export const gqlIssue = (changes: { readonly [Key in string]: Schema.Json }) => {
  return ghJson({
    data: {
      repository: {
        issue: Struct.assign(GQL_ISSUE, changes),
      },
    },
  });
};
