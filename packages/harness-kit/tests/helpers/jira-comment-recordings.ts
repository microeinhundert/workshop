/**
 * Pages of `GET /rest/api/3/issue/T-12/comment` recorded for the stand-in site, in the form Jira sends them (fields the
 * adapter does not read included); names and ids are neutral stand-ins.
 */

/**
 * A comment as Jira lists it: its id, when it was written and its rich text, one paragraph of the given text in bold.
 */
interface RecordedComment {
  readonly created: string;
  readonly id: string;
  readonly text: string;
}

/**
 * A one-paragraph rich-text document of the given text in bold.
 */
const boldDocument = (text: string) => {
  return {
    content: [
      {
        content: [
          {
            marks: [
              {
                type: 'strong',
              },
            ],
            text,
            type: 'text',
          },
        ],
        type: 'paragraph',
      },
    ],
    type: 'doc',
    version: 1,
  };
};

/**
 * A comment no account is named for, as Jira lists an anonymous one.
 */
const anonymousComment = (comment: RecordedComment) => {
  return {
    body: boldDocument(comment.text),
    created: comment.created,
    id: comment.id,
    jsdPublic: true,
    self: `https://example.atlassian.net/rest/api/3/issue/10012/comment/${comment.id}`,
    updated: comment.created,
  };
};

/**
 * A comment by the stand-in account.
 */
const adaComment = (comment: RecordedComment) => {
  return {
    ...anonymousComment(comment),
    author: {
      accountId: '5b10a2844c20165700ede21g',
      active: true,
      displayName: 'Ada Example',
    },
  };
};

/**
 * `GET /rest/api/3/issue/T-12/comment`, its first page of two: one comment of three.
 */
export const COMMENTS_T12_FIRST = {
  comments: [
    adaComment({
      created: '2026-11-03T09:00:00.000+0100',
      id: '20001',
      text: 'Reproduced',
    }),
  ],
  maxResults: 1,
  startAt: 0,
  total: 3,
};

/**
 * `GET /rest/api/3/issue/T-12/comment`, its second page of two: the last two comments of three, one anonymous.
 */
export const COMMENTS_T12_SECOND = {
  comments: [
    adaComment({
      created: '2026-11-04T10:30:00.000+0100',
      id: '20002',
      text: 'Fixed',
    }),
    anonymousComment({
      created: '2026-11-05T08:00:00.000+0100',
      id: '20003',
      text: 'Thanks',
    }),
  ],
  maxResults: 2,
  startAt: 1,
  total: 3,
};
