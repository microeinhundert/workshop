import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { LookupTable } from '@microeinhundert/effect-kit';
import { DateTime, Effect, Layer, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { claimBody } from '#src/features/claim/model/claim-records.ts';
import { openQueue } from '#src/features/queue/api/open-queue.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';
import { issueJson } from '#tests/helpers/issue-records.ts';
import { timeOf } from '#tests/helpers/times.ts';

/**
 * A claim comment of the owner, created at the time.
 */
const claimOf = (id: number, createdAt: string, body: string) => {
  return {
    body,
    created_at: createdAt,
    id,
    user: {
      login: 'owner',
    },
  };
};

/**
 * The reads of GitHub for a repository whose issue 5 is in progress with two claims: the first ran out at noon, and the
 * second was created after it, at half past noon by GitHub's clock.
 */
const reads = Layer.unwrap(
  Effect.gen(function* () {
    const body = yield* claimBody({
      run: 'run-x',
      ttlMinutes: 60,
    });

    const later = yield* claimBody({
      run: 'run-y',
      ttlMinutes: 60,
    });

    const answers = LookupTable.make({
      'repos/acme/widgets': {
        owner: {
          login: 'owner',
        },
      },
      'repos/acme/widgets/issues/5/comments?per_page=100&page=1': [claimOf(1, '2026-01-01T11:00:00Z', body), claimOf(2, '2026-01-01T12:30:00Z', later)],
      'repos/acme/widgets/issues?state=open&per_page=100&page=1': [
        issueJson({
          labels: ['in-progress'],
          number: 5,
        }),
      ],
    });

    return GitHub.layerFrom((path) => {
      return Option.match(answers.lookup(path), {
        onNone: () => {
          return GitHubFailed.make({
            message: `no answer for ${path}`,
          });
        },
        onSome: Effect.succeed,
      });
    });
  }),
);

layer(reads)('The queue where this process’s clock is behind GitHub’s', (it) => {
  it.effect('judges the claims at the latest claim’s creation time, so that the claim that ran out by then does not hold', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(timeOf('2026-01-01T11:59:00Z').pipe(DateTime.toEpochMillis));

      const queue = yield* openQueue('acme/widgets');

      assertTrue(queue.status === 'open');
      assert.strictEqual(queue.inProgress[0]?.claim?.holder, 'run-y');
    });
  });
});
