import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { JIRA_DEADLINE } from '#src/features/jira/api/jira-client.ts';
import { jiraWithRecordings } from '#tests/helpers/jira-http.ts';

describe('Jira client', () => {
  it.effect('a request Jira does not answer within the deadline fails as timed out', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([
        {
          method: 'GET',
          path: '/rest/api/3/myself',
          status: 'hang',
        },
      ]);

      const fiber = yield* tracker.whoami({}).pipe(Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(JIRA_DEADLINE);

      const error = yield* Fiber.join(fiber);

      assert.deepStrictEqual([error._tag, error.message, Duration.format(JIRA_DEADLINE)], ['ExternalTimedOut', 'jira whoami: no answer within 30s', '30s']);
    });
  });

  it.effect('an answer of another form than the operation reads fails as an unexpected answer', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([
        {
          body: {
            accountId: 7,
          },
          method: 'GET',
          path: '/rest/api/3/myself',
          status: 200,
        },
      ]);

      const error = yield* Effect.flip(tracker.whoami({}));

      assert.strictEqual(error._tag, 'ExternalProtocolViolated');
    });
  });

  it.effect('a refusal without a body Jira can be read from names the status alone', () => {
    return Effect.gen(function* () {
      const { tracker } = yield* jiraWithRecordings([
        {
          method: 'GET',
          path: '/rest/api/3/myself',
          status: 503,
        },
      ]);

      const error = yield* Effect.flip(tracker.whoami({}));

      assert.strictEqual(error.message, 'jira whoami: refused (network): Jira answered 503');
    });
  });
});
