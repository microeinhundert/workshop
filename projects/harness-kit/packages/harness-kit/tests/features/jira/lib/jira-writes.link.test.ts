import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect } from 'effect';

import { LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { jiraWithRecordings, type Recording, sentAt } from '#tests/helpers/jira-http.ts';
import { ISSUE_DOES_NOT_EXIST, LINK_TYPE_UNKNOWN, UNAUTHORIZED } from '#tests/helpers/jira-recordings.ts';

/**
 * A recorded answer to `POST /rest/api/3/issueLink` with the given status.
 */
const linkAnswer = (status: number, body: WireValue): Recording => {
  return {
    body,
    method: 'POST',
    path: '/rest/api/3/issueLink',
    status,
  };
};

describe('Jira link', () => {
  it.effect('the first issue goes in as the inward issue, so it blocks the second, the type by its configured name', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([linkAnswer(201, {})]);

      const answer = yield* tracker.link({
        from: 'T-1',
        to: 'T-2',
        type: 'blocks',
      });

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual([answer, request.method, request.url.pathname], [{}, 'POST', '/rest/api/3/issueLink']);

      assert.deepStrictEqual(request.body, {
        inwardIssue: {
          key: 'T-1',
        },
        outwardIssue: {
          key: 'T-2',
        },
        type: {
          name: 'Blocks',
        },
      });
    });
  });

  it.effect('link removes the link of an id', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([
        {
          method: 'DELETE',
          path: '/rest/api/3/issueLink/10001',
          status: 204,
        },
      ]);

      yield* tracker.link({
        remove: LinkIdSchema.make('10001'),
      });

      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual([request.method, request.url.pathname], ['DELETE', '/rest/api/3/issueLink/10001']);
    });
  });

  it.effect('a type or an issue Jira does not know is refused with the reason Jira gave', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([linkAnswer(404, LINK_TYPE_UNKNOWN), linkAnswer(404, ISSUE_DOES_NOT_EXIST)]);

      const errors = yield* Effect.forEach(
        ['Duplicates', 'blocks'],
        (type) => {
          return Effect.flip(
            tracker.link({
              from: 'T-1',
              to: 'T-99',
              type,
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(errors, (error) => {
          return error.message;
        }),
        ["jira link: not found: Jira answered 404: No issue link type with name 'Duplicates' found.", 'jira link: not found: Jira answered 404: Issue does not exist or you do not have permission to see it.'],
      );
    });
  });

  it.effect('an expired session is refused as auth and names the repair', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([linkAnswer(401, UNAUTHORIZED)]);

      const error = yield* Effect.flip(
        tracker.link({
          from: 'T-1',
          to: 'T-2',
          type: 'blocks',
        }),
      );

      assert.strictEqual(error.message, "jira link: refused (auth): Jira answered 401: Client must be authenticated to access this resource.; check that TEST_JIRA_EMAIL and TEST_JIRA_TOKEN hold the account's email address and a current API token");
    });
  });
});
