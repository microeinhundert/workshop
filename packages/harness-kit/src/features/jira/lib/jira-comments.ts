import { Array, Effect, Option, Stream, Tuple } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { issuePath, type JiraConnection, jiraRefusal, readJira, requireKey } from '#src/features/jira/api/jira-client.ts';
import { JIRA_PAGE_SIZE } from '#src/features/jira/lib/jira-search.ts';
import { descriptionMarkdown } from '#src/features/jira/model/jira-issue-details.ts';
import { type JiraComment, JiraCommentPageSchema } from '#src/features/jira/model/jira-records.ts';
import type { GET_COMMENTS_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { IssueComment } from '#src/features/tracker/model/tracker-records.ts';
import type { TrackerCall } from '#src/features/tracker/model/tracker.ts';

/**
 * Reads a page of an issue's comments.
 */
const decodeCommentPage = HttpClientResponse.schemaBodyJson(JiraCommentPageSchema);

/**
 * Where reading an issue's comments stands: the position of the next comment to ask for, and the pages read so far.
 */
interface CommentPaging {
  readonly pages: number;
  readonly startAt: number;
}

/**
 * A comment as `get_comments` reads it: its author, when it was written, and its body converted to Markdown.
 */
const issueComment = (comment: JiraComment): IssueComment => {
  return {
    author: Option.map(Option.fromNullishOr(comment.author), (author) => {
      return {
        accountId: author.accountId,
        name: author.displayName,
      };
    }),
    bodyMd: descriptionMarkdown(comment.body),
    createdAt: comment.created,
  };
};

/**
 * Reads the page of an issue's comments the paging stands at, and the paging after it: none once the page reaches the
 * total, or holds no comment; a page past the configured page cap fails instead of reading on.
 */
const readCommentPage = (jira: JiraConnection, key: string) => {
  return Effect.fnUntraced(function* (paging: CommentPaging) {
    const request = HttpClientRequest.get(issuePath(key, '/comment')).pipe(
      HttpClientRequest.setUrlParams({
        maxResults: JIRA_PAGE_SIZE,
        orderBy: 'created',
        startAt: paging.startAt,
      }),
    );

    const page = yield* readJira(
      jira,
      {
        operation: 'get_comments',
        request,
      },
      decodeCommentPage,
    );

    const next: CommentPaging = {
      pages: paging.pages + 1,
      startAt: page.startAt + page.comments.length,
    };

    if (Array.isReadonlyArrayEmpty(page.comments) || next.startAt >= page.total) {
      return Tuple.make(page.comments, Option.none<CommentPaging>());
    }

    if (next.pages >= jira.config.maxPages) {
      return yield* jiraRefusal('get_comments', 'invalid', `${key} still had more comments after ${jira.config.maxPages} pages`);
    }

    return Tuple.make(page.comments, Option.some(next));
  });
};

/**
 * `get_comments`: `GET /rest/api/3/issue/{key}/comment`, oldest first, every page of it up to the configured page cap,
 * each comment's rich text converted to Markdown.
 */
export const getComments = (jira: JiraConnection): TrackerCall<typeof GET_COMMENTS_OPERATION> => {
  return Effect.fn('jiraGetComments')(function* (input) {
    const key = yield* requireKey(jira, 'get_comments', input.key);

    const first: CommentPaging = {
      pages: 0,
      startAt: 0,
    };

    const comments = yield* Stream.paginate(first, readCommentPage(jira, key)).pipe(Stream.runCollect);

    return {
      comments: Array.map(comments, issueComment),
    };
  });
};
