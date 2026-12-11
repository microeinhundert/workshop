import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSome, assertSuccess } from '@effect/vitest/utils';
import { Array, Duration, Effect, Result, String } from 'effect';
import { TestClock } from 'effect/testing';

import { type StatePatch, writeState } from '#src/features/claim/api/write-state.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { commentIdsOf, onlyStateOf, statesOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';
import { timeOf } from '#tests/helpers/times.ts';

/**
 * Writes the state of the fake issue for a run.
 */
const writeAs = (run: string, patch: StatePatch) => {
  return writeState(
    {
      issue: ISSUE,
      repository: REPOSITORY,
    },
    run,
    patch,
  );
};

layer(FakeRepository.layer, {
  buildPerTest: true,
})('Writing the state of a task', (it) => {
  it.effect('refuses a run that holds no claim, and one whose claim another run’s lies below', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      const none = yield* writeAs('run-b', {
        branch: 'x',
      });

      yield* claimAs('run-a');

      const other = yield* writeAs('run-b', {
        branch: 'x',
      });

      const states = yield* statesOf(fakeRepository);

      assertFailure(none, 'Run run-b does not hold issue #7: no claim is live.');
      assertFailure(other, 'Run run-a holds issue #7 until 2026-01-01T14:00:00.000Z, not run run-b.');
      assert.deepStrictEqual(states, []);
    });
  });

  it.effect('refuses the holder within the margin of its claim’s end, and writes again once it renewed', () => {
    return Effect.gen(function* () {
      yield* atNoon;
      yield* claimAs('run-a', 10);
      yield* TestClock.adjust(Duration.minutes(2));

      const early = yield* writeAs('run-a', {
        branch: 'x',
      });

      yield* TestClock.adjust(Duration.minutes(3));

      const inside = yield* writeAs('run-a', {
        branch: 'x',
      });

      yield* claimAs('run-a', 60);

      const renewed = yield* writeAs('run-a', {
        branch: 'x',
      });

      assert.isTrue(Result.isSuccess(early));
      assertFailure(inside, 'Run run-a holds issue #7 only until 2026-01-01T12:10:00.000Z, within 5 minutes of now: claim it again first.');
      assert.isTrue(Result.isSuccess(renewed));
    });
  });

  it.effect('posts the state comment once and edits it from then on, keeping the fields the call leaves out', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a');

      const first = yield* writeAs('run-a', {
        branch: 'claude/x',
        brief: 'close --> it',
        lastStep: 'one',
      });

      yield* TestClock.adjust(Duration.minutes(1));

      const second = yield* writeAs('run-a', {
        nextStep: 'two',
        pullRequest: 5,
      });

      const stored = yield* onlyStateOf(fakeRepository);
      const writes = yield* fakeRepository.writes;

      assertSuccess(first, {
        branch: 'claude/x',
        brief: 'close --> it',
        failures: [],
        lastStep: 'one',
        parked: false,
        updatedAt: timeOf('2026-01-01T12:00:03Z'),
        updatedBy: 'run-a',
      });
      assertSuccess(second, {
        branch: 'claude/x',
        brief: 'close --> it',
        failures: [],
        lastStep: 'one',
        nextStep: 'two',
        parked: false,
        pullRequest: 5,
        updatedAt: timeOf('2026-01-01T12:01:03Z'),
        updatedBy: 'run-a',
      });
      assertSome(stored, Result.getOrThrow(second));
      assert.lengthOf(Array.filter(writes, String.startsWith('PATCH ')), 1);
    });
  });

  it.effect('edits the state comment of the lowest id and deletes any other the owner wrote', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      const seeded = {
        failures: [],
        parked: false,
        updatedAt: timeOf('2026-01-01T11:00:00Z'),
        updatedBy: 'run-old',
      };

      yield* fakeRepository.stateComment(OWNER, {
        ...seeded,
        lastStep: 'the oldest',
      });
      yield* fakeRepository.stateComment(OWNER, {
        ...seeded,
        lastStep: 'a duplicate',
      });
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 120,
      });

      const outcome = yield* writeAs('run-a', {
        nextStep: 'go',
      });

      const ids = yield* commentIdsOf(fakeRepository);

      assertSuccess(outcome, {
        ...seeded,
        lastStep: 'the oldest',
        nextStep: 'go',
        updatedAt: timeOf('2026-01-01T12:00:00Z'),
        updatedBy: 'run-a',
      });
      assert.deepStrictEqual(ids, [100, 102]);
    });
  });

  it.effect('ignores a state comment of anyone but the owner, and writes the owner’s own', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-a',
        ttlMinutes: 120,
      });
      yield* fakeRepository.stateComment('somebody', {
        failures: [],
        lastStep: 'planted',
        parked: false,
        updatedAt: timeOf('2026-01-01T11:00:00Z'),
        updatedBy: 'run-x',
      });

      const outcome = yield* writeAs('run-a', {
        nextStep: 'go',
      });

      const states = yield* statesOf(fakeRepository);

      assert.isTrue(Result.isSuccess(outcome));

      assert.deepStrictEqual(
        Array.map(states, (state) => {
          return state.lastStep;
        }),
        ['planted', undefined],
      );
    });
  });

  it.effect('judges the margin at the creation time of the latest listed claim where GitHub’s clock is ahead', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.skewBy(Duration.minutes(10));
      yield* claimAs('run-a', 5);

      const outcome = yield* writeAs('run-a', {
        branch: 'x',
      });

      assertFailure(outcome, 'Run run-a holds issue #7 only until 2026-01-01T12:15:00.000Z, within 5 minutes of now: claim it again first.');
    });
  });
});
