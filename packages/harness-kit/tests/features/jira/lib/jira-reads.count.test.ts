import { assert, describe, it } from '@effect/vitest';
import type { WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect } from 'effect';

import { jiraWithRecordings, type Recording } from '#tests/helpers/jira-http.ts';
import { JQL_REJECTED, keysPage } from '#tests/helpers/jira-recordings.ts';

/**
 * A recorded answer to one search page.
 */
const searchAnswer = (body: WireValue, status = 200): Recording => {
  return {
    body,
    method: 'POST',
    path: '/rest/api/3/search/jql',
    status,
  };
};

/**
 * An endless search: five pages, each naming the next.
 */
const ENDLESS = Array.makeBy(5, (index) => {
  return searchAnswer(keysPage([`T-${index + 1}`], `p${index}`));
});

describe('Jira count', () => {
  it.effect('the count adds up every page, and three pages cost three calls', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([searchAnswer(keysPage(['T-1', 'T-2'], 'a')), searchAnswer(keysPage(['T-3', 'T-4'], 'b')), searchAnswer(keysPage(['T-5'], null))]);

      const counted = yield* tracker.count({
        query: 'project = T',
      });

      const requests = yield* sent;

      assert.deepStrictEqual([counted.count, requests.length], [5, 3]);
    });
  });

  it.effect('the count asks for keys alone and carries the cursor the page named', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings([searchAnswer(keysPage(['T-1'], 'a')), searchAnswer(keysPage(['T-2'], null))]);

      yield* tracker.count({
        query: 'project = T',
      });

      const requests = yield* sent;

      assert.deepStrictEqual(
        Array.map(requests, (request) => {
          return request.body;
        }),
        [
          {
            fields: ['key'],
            jql: 'project = T',
            maxResults: 100,
          },
          {
            fields: ['key'],
            jql: 'project = T',
            maxResults: 100,
            nextPageToken: 'a',
          },
        ],
      );
    });
  });

  it.effect('a key Jira sends on two pages counts once, and a query that matches nothing counts 0', () => {
    return Effect.gen(function* () {
      const twice = yield* jiraWithRecordings([searchAnswer(keysPage(['T-1', 'T-2'], 'a')), searchAnswer(keysPage(['T-2', 'T-3'], null))]);
      const none = yield* jiraWithRecordings([searchAnswer(keysPage([], null))]);

      const counts = yield* Effect.forEach(
        [twice.tracker, none.tracker],
        (tracker) => {
          return tracker.count({
            query: 'project = T',
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(counts, (counted) => {
          return counted.count;
        }),
        [3, 0],
      );
    });
  });

  it.effect('a cursor Jira sends twice, or a next page with no cursor, stops the count', () => {
    return Effect.gen(function* () {
      const repeated = yield* jiraWithRecordings([searchAnswer(keysPage(['T-1'], 'a')), searchAnswer(keysPage(['T-2'], 'a'))]);

      const missing = yield* jiraWithRecordings([
        searchAnswer({
          isLast: false,
          issues: [],
        }),
      ]);

      const errors = yield* Effect.forEach(
        [repeated.tracker, missing.tracker],
        (tracker) => {
          return Effect.flip(
            tracker.count({
              query: 'project = T',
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
        ['jira count: unexpected answer from Jira: Jira sent no new page cursor', 'jira count: unexpected answer from Jira: Jira sent no new page cursor'],
      );
    });
  });

  it.effect('a server that never ends stops at the page cap, after as many calls as the cap', () => {
    return Effect.gen(function* () {
      const { sent, tracker } = yield* jiraWithRecordings(ENDLESS, {
        maxPages: 3,
      });

      const error = yield* Effect.flip(
        tracker.count({
          query: 'project = T',
        }),
      );

      const requests = yield* sent;

      assert.deepStrictEqual([error.message, requests.length], ['jira count: refused (invalid): the query still had more pages after 3; narrow it: project = T', 3]);
    });
  });

  it.effect('a query Jira rejects is refused as invalid with the reason Jira gave about the JQL', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([searchAnswer(JQL_REJECTED, 400)]);

      const error = yield* Effect.flip(
        tracker.count({
          query: 'project = T garbage',
        }),
      );

      assert.strictEqual(error.message, "jira count: refused (invalid): Jira answered 400: Error in the JQL Query: Expecting either 'OR' or 'AND' but got 'garbage'. (line 1, character 18)");
    });
  });

  it.effect('a request that does not reach Jira is refused as network', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([
        {
          method: 'POST',
          path: '/rest/api/3/search/jql',
          status: 'network',
        },
      ]);

      const error = yield* Effect.flip(
        tracker.count({
          query: 'project = T',
        }),
      );

      assert.strictEqual(error.message, 'jira count: refused (network): Jira is out of reach: TransportError');
    });
  });
});
