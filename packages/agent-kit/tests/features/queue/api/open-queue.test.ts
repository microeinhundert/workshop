import { assert, describe, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, DateTime, Effect, Layer, Option, type Schema } from 'effect';
import { TestClock } from 'effect/testing';

import { claimBody, stateBody } from '#src/features/claim/model/claim-records.ts';
import { openQueue } from '#src/features/queue/api/open-queue.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';
import { issueJson } from '#tests/helpers/issue-records.ts';
import { NOON, timeOf } from '#tests/helpers/times.ts';

/**
 * A comment of the owner at a time before noon.
 */
const commentOf = (id: number, minutesBeforeNoon: number, body: string) => {
  return {
    body,
    created_at: DateTime.formatIso(
      DateTime.subtract(NOON, {
        minutes: minutesBeforeNoon,
      }),
    ),
    id,
    user: {
      login: 'owner',
    },
  };
};

/**
 * The reads of GitHub for a repository: its open issues, its owner and the comments of two issues in progress.
 */
const readsOf = (issues: readonly Schema.Json[]) => {
  return Layer.unwrap(
    Effect.gen(function* () {
      const claimX = yield* claimBody({
        run: 'run-x',
        ttlMinutes: 60,
      });

      const claimY = yield* claimBody({
        run: 'run-y',
        ttlMinutes: 60,
      });

      const stateText = yield* stateBody({
        failures: [],
        lastStep: 'wrote the test',
        parked: false,
        updatedAt: timeOf('2026-01-01T11:00:00Z'),
        updatedBy: 'run-x',
      });

      const answers = LookupTable.make({
        'repos/acme/widgets': {
          owner: {
            login: 'owner',
          },
        },
        'repos/acme/widgets/issues/5/comments?per_page=100&page=1': [commentOf(1, 30, claimX), commentOf(2, 20, stateText)],
        'repos/acme/widgets/issues/6/comments?per_page=100&page=1': [commentOf(3, 200, claimY)],
        'repos/acme/widgets/issues?state=open&per_page=100&page=1': issues,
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
};

/**
 * The open issues of the repository, from which the cases pick.
 */
const ISSUES = [
  issueJson({
    number: 1,
  }),
  issueJson({
    app: 'claude',
    labels: ['needs-triage'],
    number: 2,
  }),
  issueJson({
    app: 'claude',
    labels: ['ready-for-agent'],
    number: 3,
  }),
  issueJson({
    app: 'claude',
    labels: ['ready-for-agent', 'priority'],
    number: 4,
  }),
  issueJson({
    app: 'claude',
    labels: ['in-progress'],
    number: 5,
  }),
  issueJson({
    app: 'claude',
    labels: ['in-progress'],
    number: 6,
  }),
  issueJson({
    labels: ['ready-for-human'],
    number: 7,
  }),
  issueJson({
    labels: ['needs-info', 'ready-for-agent'],
    number: 8,
  }),
  issueJson({
    labels: ['wontfix'],
    number: 9,
  }),
  issueJson({
    assignees: ['owner'],
    number: 10,
  }),
  issueJson({
    isPullRequest: true,
    labels: ['ready-for-agent', 'agent-pause'],
    number: 11,
  }),
  issueJson({
    login: 'somebody',
    number: 12,
  }),
  issueJson({
    labels: ['priority'],
    number: 13,
  }),
  issueJson({
    labels: ['ready-for-agent'],
    number: 14,
  }),
];

/**
 * The numbers of the issues of a list.
 */
const numbersOf = (
  entries: readonly {
    readonly number: number;
  }[],
) => {
  return Array.map(entries, (entry) => {
    return entry.number;
  });
};

describe('The queue', () => {
  layer(readsOf(ISSUES))('of open issues', (it) => {
    it.effect('lists each issue in one list, in the order of the queue, and skips pull requests', () => {
      return Effect.gen(function* () {
        const queue = yield* openQueue('acme/widgets');

        assertTrue(queue.status === 'open');
        assert.deepStrictEqual(numbersOf(queue.untriaged), [13, 1, 2]);
        assert.deepStrictEqual(numbersOf(queue.ready), [4, 14, 3]);
        assert.deepStrictEqual(numbersOf(queue.waitingForOwner), [7, 8]);
        assert.deepStrictEqual(numbersOf(queue.inProgress), [5, 6]);
      });
    });

    it.effect('gives an issue in progress its state and the run that holds it until when, none where the claim ran out', () => {
      return Effect.gen(function* () {
        yield* TestClock.setTime(NOON.pipe(DateTime.toEpochMillis));

        const queue = yield* openQueue('acme/widgets');

        assertTrue(queue.status === 'open');
        assert.deepStrictEqual(queue.inProgress[0]?.claim, {
          holder: 'run-x',
          until: timeOf('2026-01-01T12:30:00Z'),
        });
        assert.strictEqual(queue.inProgress[0]?.state?.lastStep, 'wrote the test');
        assert.strictEqual(queue.inProgress[1]?.claim, null);
        assert.strictEqual(queue.inProgress[1]?.state, null);
      });
    });
  });

  layer(
    readsOf([
      ...ISSUES,
      issueJson({
        labels: ['agent-pause'],
        number: 20,
      }),
      issueJson({
        labels: ['agent-pause'],
        number: 16,
      }),
    ]),
  )('where an issue pauses the agents', (it) => {
    it.effect('says only which issues pause them', () => {
      return Effect.gen(function* () {
        const paused = yield* openQueue('acme/widgets');

        assert.deepStrictEqual(paused, {
          pausedBy: [16, 20],
          status: 'paused',
        });
      });
    });
  });

  layer(
    readsOf([
      issueJson({
        isPullRequest: true,
        labels: ['agent-pause'],
        number: 11,
      }),
    ]),
  )('where only a pull request has the label agent-pause', (it) => {
    it.effect('is open, the pull request’s label not counting', () => {
      return Effect.gen(function* () {
        const queue = yield* openQueue('acme/widgets');

        assert.deepStrictEqual(queue, {
          inProgress: [],
          ready: [],
          status: 'open',
          untriaged: [],
          waitingForOwner: [],
        });
      });
    });
  });
});
