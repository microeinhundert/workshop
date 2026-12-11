import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { LookupTable } from '@microeinhundert/effect-kit';
import { DateTime, Effect, Layer, Option, Predicate } from 'effect';
import { TestClock } from 'effect/testing';

import { claimBody } from '#src/features/claim/model/claim-records.ts';
import { openQueue } from '#src/features/queue/api/open-queue.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';
import { issueJson } from '#tests/helpers/issue-records.ts';
import { NOON } from '#tests/helpers/times.ts';

/**
 * A comment of a login (`null` for an account that is gone) a few minutes before noon.
 */
const commentOf = (id: number, login: null | string, body: string) => {
  return {
    body,
    created_at: DateTime.formatIso(
      DateTime.subtract(NOON, {
        minutes: 10,
      }),
    ),
    id,
    user: Predicate.isNull(login)
      ? null
      : {
          login,
        },
  };
};

/**
 * The reads of GitHub for a repository whose issue 5 is in progress, with claims of a stranger and of an account that
 * is gone, and whose issues 6 and 7 were filed by an account that is gone.
 */
const reads = Layer.unwrap(
  Effect.gen(function* () {
    const claim = yield* claimBody({
      run: 'run-x',
      ttlMinutes: 60,
    });

    const answers = LookupTable.make({
      'repos/acme/widgets': {
        owner: {
          login: 'owner',
        },
      },
      'repos/acme/widgets/issues/5/comments?per_page=100&page=1': [commentOf(1, 'somebody', claim), commentOf(2, null, claim)],
      'repos/acme/widgets/issues?state=open&per_page=100&page=1': [
        issueJson({
          labels: ['in-progress'],
          number: 5,
        }),
        issueJson({
          labels: ['needs-triage'],
          login: null,
          number: 6,
        }),
        issueJson({
          login: null,
          number: 7,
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

layer(reads)('The queue where accounts are not the owner', (it) => {
  it.effect('lets no claim of a stranger or of an account that is gone hold an issue in progress', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOON.pipe(DateTime.toEpochMillis));

      const queue = yield* openQueue('acme/widgets');

      assertTrue(queue.status === 'open');
      assert.strictEqual(queue.inProgress[0]?.number, 5);
      assert.strictEqual(queue.inProgress[0]?.claim, null);
    });
  });

  it.effect('takes an issue of an account that is gone for no hand-filed issue of the owner', () => {
    return Effect.gen(function* () {
      const queue = yield* openQueue('acme/widgets');

      assertTrue(queue.status === 'open');
      assert.strictEqual(queue.untriaged.length, 1);
      assert.strictEqual(queue.untriaged[0]?.number, 6);
      assert.isFalse(queue.untriaged[0]?.byOwner);
    });
  });
});
