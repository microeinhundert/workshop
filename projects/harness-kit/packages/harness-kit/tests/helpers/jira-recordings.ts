import { Array, Predicate } from 'effect';

/**
 * Responses of the Jira Cloud REST API recorded for the stand-in site, in the form Jira sends them (fields the adapter
 * does not read included); keys, names and ids are neutral stand-ins.
 */

/**
 * `GET /rest/api/3/issue/T-12`: an in-progress story with a rich-text description, a parent, and a link each way.
 */
export const ISSUE_T12 = {
  expand: 'renderedFields,names,schema,operations,editmeta,changelog,versionedRepresentations',
  fields: {
    assignee: {
      accountId: '5b10a2844c20165700ede21g',
      active: true,
      displayName: 'Ada Example',
    },
    customfield_10016: 3,
    description: {
      content: [
        {
          attrs: {
            level: 2,
          },
          content: [
            {
              text: 'Goal',
              type: 'text',
            },
          ],
          type: 'heading',
        },
        {
          content: [
            {
              text: 'Parse the ',
              type: 'text',
            },
            {
              marks: [
                {
                  type: 'code',
                },
              ],
              text: 'lib.sh',
              type: 'text',
            },
            {
              text: ' cases.',
              type: 'text',
            },
          ],
          type: 'paragraph',
        },
      ],
      type: 'doc',
      version: 1,
    },
    issuelinks: [
      {
        id: '10001',
        outwardIssue: {
          fields: {
            summary: 'Ship the parser',
          },
          id: '10013',
          key: 'T-13',
        },
        type: {
          id: '10000',
          inward: 'is blocked by',
          name: 'Blocks',
          outward: 'blocks',
        },
      },
      {
        id: '10002',
        inwardIssue: {
          fields: {
            summary: 'Design the grammar',
          },
          id: '10011',
          key: 'T-11',
        },
        type: {
          id: '10003',
          inward: 'relates to',
          name: 'Relates',
          outward: 'relates to',
        },
      },
    ],
    issuetype: {
      hierarchyLevel: 0,
      id: '10001',
      name: 'Story',
    },
    parent: {
      fields: {
        summary: 'Shell parsing',
      },
      id: '10010',
      key: 'T-10',
    },
    status: {
      id: '3',
      name: 'In Progress',
      statusCategory: {
        colorName: 'yellow',
        id: 4,
        key: 'indeterminate',
        name: 'In Progress',
      },
    },
    summary: 'Parse heredocs',
  },
  id: '10012',
  key: 'T-12',
  self: 'https://example.atlassian.net/rest/api/3/issue/10012',
};

/**
 * `GET /rest/api/3/issue/T-1`: a new epic with no assignee, description, parent or links.
 */
export const ISSUE_T1 = {
  fields: {
    assignee: null,
    description: null,
    issuelinks: [],
    issuetype: {
      hierarchyLevel: 1,
      name: 'Epic',
    },
    parent: null,
    status: {
      name: 'To Do',
      statusCategory: {
        key: 'new',
      },
    },
    summary: 'Shell parsing',
  },
  key: 'T-1',
};

/**
 * Jira's answer to a key it does not know (404).
 */
export const ISSUE_DOES_NOT_EXIST = {
  errorMessages: ['Issue does not exist or you do not have permission to see it.'],
  errors: {},
};

/**
 * Jira's answer to expired credentials (401).
 */
export const UNAUTHORIZED = {
  errorMessages: ['Client must be authenticated to access this resource.'],
};

/**
 * Jira's answer to a JQL query it cannot parse (400).
 */
export const JQL_REJECTED = {
  errorMessages: ["Error in the JQL Query: Expecting either 'OR' or 'AND' but got 'garbage'. (line 1, character 18)"],
  warningMessages: [],
};

/**
 * A page of a key-only search with the given keys, and the token of the page after it, `null` for the last page.
 */
export const keysPage = (keys: readonly string[], nextPageToken: null | string) => {
  return {
    isLast: Predicate.isNull(nextPageToken),
    issues: Array.map(keys, (key, index) => {
      return {
        id: `${10_100 + index}`,
        key,
      };
    }),
    nextPageToken,
  };
};

/**
 * `GET /rest/api/3/issue/T-12/transitions`: the transitions an in-progress story can take.
 */
export const TRANSITIONS_T12 = {
  expand: 'transitions',
  transitions: [
    {
      hasScreen: false,
      id: '21',
      name: 'Start review',
      to: {
        name: 'In Review',
        statusCategory: {
          key: 'indeterminate',
        },
      },
    },
    {
      hasScreen: false,
      id: '31',
      name: 'Done',
      to: {
        name: 'Done',
        statusCategory: {
          key: 'done',
        },
      },
    },
  ],
};

/**
 * `GET /rest/api/3/myself`: the stand-in account.
 */
export const MYSELF = {
  accountId: '5b10a2844c20165700ede21g',
  active: true,
  displayName: 'Ada Example',
  emailAddress: 'agent@example.com',
  timeZone: 'Europe/Berlin',
};

/**
 * `POST /rest/api/3/issue` (201): the issue it created.
 */
export const CREATED_T14 = {
  id: '10014',
  key: 'T-14',
  self: 'https://example.atlassian.net/rest/api/3/issue/10014',
};

/**
 * `PUT /rest/agile/1.0/issue/rank` (207): one issue ranked, one refused with a reason, one refused without.
 */
export const RANK_PARTIAL = {
  entries: [
    {
      issueId: 10_013,
      issueKey: 'T-13',
      status: 200,
    },
    {
      errors: ['Issue T-14 is not on a board'],
      issueId: 10_014,
      issueKey: 'T-14',
      status: 400,
    },
    {
      issueId: 10_015,
      issueKey: 'T-15',
      status: 404,
    },
  ],
};

/**
 * Jira's answer to a link type it does not know (404).
 */
export const LINK_TYPE_UNKNOWN = {
  errorMessages: ["No issue link type with name 'Duplicates' found."],
  errors: {},
};
