import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { Effect, Fiber, Option, Result } from 'effect';
import { TestClock } from 'effect/testing';

import { claimTask, SETTLE_DELAY } from '#src/features/claim/api/claim-task.ts';
import type { State } from '#src/features/claim/model/claim-records.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { claimIdsOf, onlyStateOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';
import { timeOf } from '#tests/helpers/times.ts';

/**
 * The state of a task parked after two failed attempts.
 */
const PARKED: State = {
  failures: [
    {
      at: timeOf('2026-01-01T10:00:00Z'),
      run: 'run-x',
      tried: 'one',
    },
    {
      at: timeOf('2026-01-01T10:30:00Z'),
      run: 'run-x',
      tried: 'two',
    },
  ],
  parked: true,
  updatedAt: timeOf('2026-01-01T10:30:00Z'),
  updatedBy: 'run-x',
};

layer(FakeRepository.layer, {
  buildPerTest: true,
})('A claim that is refused before it is posted', (it) => {
  it.effect.each([
    {
      label: 'ready-for-human',
    },
    {
      label: 'needs-info',
    },
    {
      label: 'agent-pause',
    },
  ])('names the label $label of the issue and writes nothing', ({ label }) => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.labelWith(label);

      const outcome = yield* claimAs('run-a');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, `Issue #7 carries the label ${label}, which keeps the agents off it.`);
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('says that the issue is closed, and writes nothing', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.close;

      const outcome = yield* claimAs('run-a');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, 'Issue #7 is closed.');
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('keeps off a parked task while the issue still carries ready-for-human', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.labelWith('ready-for-human');
      yield* fakeRepository.stateComment(OWNER, PARKED);

      const outcome = yield* claimAs('run-a');
      const writes = yield* fakeRepository.writes;

      assertFailure(outcome, 'Issue #7 carries the label ready-for-human, which keeps the agents off it.');
      assert.deepStrictEqual(writes, []);
    });
  });

  it.effect('takes a parked task back once the owner removed ready-for-human, and clears the parking and the failures', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.stateComment(OWNER, PARKED);

      const outcome = yield* claimAs('run-a');
      const state = yield* onlyStateOf(fakeRepository);

      assert.isTrue(Result.isSuccess(outcome));
      assert.deepStrictEqual(
        Option.map(state, (held) => {
          return [held.parked, held.failures.length, held.updatedBy];
        }),
        Option.some([false, 0, 'run-a']),
      );
    });
  });

  it.effect('loses where the task was parked (ready-for-human) while it waited, deleting its claim and naming the label', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      const fiber = yield* forkUntilSleeping(
        claimTask({
          issue: ISSUE,
          repository: REPOSITORY,
          run: 'run-a',
          ttlMinutes: 120,
        }),
        SETTLE_DELAY,
      );

      yield* fakeRepository.labelWith('ready-for-human');
      yield* TestClock.adjust(SETTLE_DELAY);

      const outcome = yield* Fiber.join(fiber);
      const claimIds = yield* claimIdsOf(fakeRepository);
      const held = yield* fakeRepository.issue;

      assertFailure(outcome, 'Issue #7 carries the label ready-for-human, which keeps the agents off it.');
      assert.deepStrictEqual(claimIds, []);
      assert.deepStrictEqual(held.labels, ['ready-for-human']);
    });
  });

  it.effect('loses where the issue was closed while it waited', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      const fiber = yield* forkUntilSleeping(
        claimTask({
          issue: ISSUE,
          repository: REPOSITORY,
          run: 'run-a',
          ttlMinutes: 120,
        }),
        SETTLE_DELAY,
      );

      yield* fakeRepository.close;
      yield* TestClock.adjust(SETTLE_DELAY);

      const outcome = yield* Fiber.join(fiber);

      assertFailure(outcome, 'Issue #7 is closed.');
    });
  });

  it.effect('refuses to take a parked task back with a claim too short to write the cleared state', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.stateComment(OWNER, PARKED);

      const outcome = yield* claimAs('run-a', 5);
      const claimIds = yield* claimIdsOf(fakeRepository);
      const state = yield* onlyStateOf(fakeRepository);

      assertFailure(outcome, 'Issue #7 was handed back, but a claim of 5 minutes leaves no time to write its state: claim for more than 5 minutes.');
      assert.deepStrictEqual(claimIds, []);
      assert.deepStrictEqual(
        Option.map(state, (held) => {
          return held.failures.length;
        }),
        Option.some(2),
      );
    });
  });

  it.effect('names the holder and until when where another run holds the issue', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      yield* claimAs('run-a', 30);

      const outcome = yield* claimAs('run-b');

      assertFailure(outcome, 'Run run-a holds issue #7 until 2026-01-01T12:30:00.000Z.');
    });
  });

  it.effect('says that a renewal was refused and that the run still holds the issue until when', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a', 30);
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-b',
        ttlMinutes: 30,
      });

      const outcome = yield* claimAs('run-a', 30);
      const claimIds = yield* claimIdsOf(fakeRepository);

      assertFailure(outcome, 'The renewal of run run-a was refused: another run’s claim is live on issue #7. Run run-a still holds it until 2026-01-01T12:30:00.000Z.');
      assert.deepStrictEqual(claimIds, [100, 101]);
    });
  });
});
