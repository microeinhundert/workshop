import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, Option } from 'effect';

import { AccountIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { COMMENTS_T12_FIRST, COMMENTS_T12_SECOND } from '#tests/helpers/jira-comment-recordings.ts';
import { jiraWithRecordings, type Recording, sentAt } from '#tests/helpers/jira-http.ts';
import { ISSUE_DOES_NOT_EXIST } from '#tests/helpers/jira-recordings.ts';
import { utcTime } from '#tests/helpers/utc-time.ts';

/**
 * A recorded answer to `GET /rest/api/3/issue/{key}/comment`.
 */
const commentsAnswer = (key: string, body: WireValue, status = 200): Recording => {
  return {
    body,
    method: 'GET',
    path: `/rest/api/3/issue/${key}/comment`,
    status,
  };
};

/**
 * A page of comments that always says more are left.
 */
const ENDLESS_PAGE = {
  ...COMMENTS_T12_FIRST,
  total: 1000,
};

describe('Jira comments', () => {
  it.effect('get_comments asks for the comments of the issue page by page, oldest first, and reads each with its author, UTC time and Markdown body', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([commentsAnswer('T-12', COMMENTS_T12_FIRST), commentsAnswer('T-12', COMMENTS_T12_SECOND)]);

      const read = yield* tracker.getComments({
        key: 'T-12',
      });

      const first = yield* sentAt(sent, 0);
      const second = yield* sentAt(sent, 1);

      assert.deepStrictEqual(
        Array.map([first, second], (request) => {
          return [request.method, request.url.pathname, request.url.searchParams.get('orderBy'), request.url.searchParams.get('startAt'), request.url.searchParams.get('maxResults')];
        }),
        [
          ['GET', '/rest/api/3/issue/T-12/comment', 'created', '0', '100'],
          ['GET', '/rest/api/3/issue/T-12/comment', 'created', '1', '100'],
        ],
      );

      const ada = Option.some({
        accountId: AccountIdSchema.make('5b10a2844c20165700ede21g'),
        name: 'Ada Example',
      });

      assert.deepStrictEqual(read, {
        comments: [
          {
            author: ada,
            bodyMd: '**Reproduced**',
            createdAt: yield* utcTime('2026-11-03T08:00:00Z'),
          },
          {
            author: ada,
            bodyMd: '**Fixed**',
            createdAt: yield* utcTime('2026-11-04T09:30:00Z'),
          },
          {
            author: Option.none(),
            bodyMd: '**Thanks**',
            createdAt: yield* utcTime('2026-11-05T07:00:00Z'),
          },
        ],
      });
    });
  });

  it.effect('a missing issue is refused as not found, with the reason Jira gave', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([commentsAnswer('T-99', ISSUE_DOES_NOT_EXIST, 404)]);

      const error = yield* Effect.flip(
        tracker.getComments({
          key: 'T-99',
        }),
      );

      assert.deepStrictEqual([error._tag, error.message], ['ExternalNotFound', 'jira get_comments: not found: Jira answered 404: Issue does not exist or you do not have permission to see it.']);
    });
  });

  it.effect('a malformed key is refused as invalid before any request', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([]);

      const error = yield* Effect.flip(
        tracker.getComments({
          key: 't12',
        }),
      );

      const requests = yield* sent;

      assert.deepStrictEqual([error._tag, requests], ['ExternalRefused', []]);
    });
  });

  it.effect('comments that still have more pages at the page cap fail instead of reading on', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([commentsAnswer('T-12', ENDLESS_PAGE), commentsAnswer('T-12', ENDLESS_PAGE)], {
        maxPages: 2,
      });

      const error = yield* Effect.flip(
        tracker.getComments({
          key: 'T-12',
        }),
      );

      const requests = yield* sent;

      assert.deepStrictEqual([error._tag, error.message, requests.length], ['ExternalRefused', 'jira get_comments: refused (invalid): T-12 still had more comments after 2 pages', 2]);
    });
  });

  it.effect('a page that holds no comments before the total ends the reading instead of asking again', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([
        commentsAnswer('T-12', {
          comments: [],
          maxResults: 100,
          startAt: 0,
          total: 2,
        }),
      ]);

      const read = yield* tracker.getComments({
        key: 'T-12',
      });

      const requests = yield* sent;

      assert.deepStrictEqual([read.comments, requests.length], [[], 1]);
    });
  });
});
