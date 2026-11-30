/**
 * The marker of a finish comment.
 */
export const FINISH_MARKER = '<!-- finished -->';

/**
 * A comment as GitHub's GraphQL API answers it.
 */
const gqlComment = (id: string, body: string) => {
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
      },
      id: 'thread-2',
      isOutdated: true,
      isResolved: true,
      line: null,
      path: 'README.md',
    },
  ],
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
