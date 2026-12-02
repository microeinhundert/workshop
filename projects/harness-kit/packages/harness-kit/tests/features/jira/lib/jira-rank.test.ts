import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, pipe } from 'effect';

import { jiraWithRecordings, type Recording, sentAt } from '#tests/helpers/jira-http.ts';
import { RANK_PARTIAL } from '#tests/helpers/jira-recordings.ts';

/**
 * A recorded answer to `PUT /rest/agile/1.0/issue/rank` with the given status.
 */
const rankAnswer = (status: number, body: WireValue = null): Recording => {
  return {
    body,
    method: 'PUT',
    path: '/rest/agile/1.0/issue/rank',
    status,
  };
};

/**
 * 120 keys after the anchor T-1: T-2 to T-121.
 */
const MANY_KEYS = Array.makeBy(120, (index) => {
  return `T-${index + 2}`;
});

describe('Jira rank', () => {
  it.effect('the first key is the anchor, and the other keys follow it in order, in one request to the rank endpoint of the Jira Software API', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([rankAnswer(204)]);

      yield* tracker.rank({
        after: 'T-1',
        keys: ['T-3', 'T-2'],
      });

      const requests = yield* sent;
      const request = yield* sentAt(sent, 0);

      assert.deepStrictEqual([requests.length, request.method, request.url.pathname], [1, 'PUT', '/rest/agile/1.0/issue/rank']);

      assert.deepStrictEqual(request.body, {
        issues: ['T-3', 'T-2'],
        rankAfterIssue: 'T-1',
      });
    });
  });

  it.effect('more than 50 keys go out in batches of 50, each after the last key of the batch before', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([rankAnswer(204), rankAnswer(204), rankAnswer(204)]);

      const answer = yield* tracker.rank({
        before: 'T-1',
        keys: MANY_KEYS,
      });

      const requests = yield* sent;

      assert.deepStrictEqual(answer, {});

      assert.deepStrictEqual(
        Array.map(requests, (request) => {
          return request.body;
        }),
        [
          {
            issues: Array.take(MANY_KEYS, 50),
            rankBeforeIssue: 'T-1',
          },
          {
            issues: pipe(MANY_KEYS, Array.drop(50), Array.take(50)),
            rankAfterIssue: 'T-51',
          },
          {
            issues: Array.drop(MANY_KEYS, 100),
            rankAfterIssue: 'T-101',
          },
        ],
      );
    });
  });

  it.effect('a partial answer is refused with the issue that failed', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([rankAnswer(207, RANK_PARTIAL)]);

      const error = yield* Effect.flip(
        tracker.rank({
          after: 'T-1',
          keys: ['T-13', 'T-14', 'T-15'],
        }),
      );

      assert.strictEqual(error.message, 'jira rank: refused (invalid): Jira did not rank T-14: Issue T-14 is not on a board, T-15: ');
    });
  });

  it.effect('a refused order is refused with the reason Jira gave', () => {
    return Effect.gen(function* () {
      const refusal = {
        errorMessages: ['Rank change is not allowed.'],
      };

      const { tracker } = yield* jiraWithRecordings([rankAnswer(400, refusal)]);

      const error = yield* Effect.flip(
        tracker.rank({
          after: 'T-1',
          keys: ['T-13'],
        }),
      );

      assert.strictEqual(error.message, 'jira rank: refused (invalid): Jira answered 400: Rank change is not allowed.');
    });
  });
});
