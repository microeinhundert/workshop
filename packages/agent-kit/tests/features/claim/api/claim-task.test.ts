import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { Array, DateTime, Duration, Effect, Fiber, Option, Predicate, Result } from 'effect';
import { TestClock } from 'effect/testing';

import { claimTask, SETTLE_DELAY } from '#src/features/claim/api/claim-task.ts';
import { claimMarkerOf } from '#src/features/claim/model/claim-records.ts';
import { ISSUE, OWNER, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { commentIdsOf } from '#tests/helpers/fake-state.ts';
import { atNoon, claimAs } from '#tests/helpers/settled-claim.ts';
import { NOON } from '#tests/helpers/times.ts';

layer(FakeRepository.layer, {
  buildPerTest: true,
})('Claiming a task', (it) => {
  it.effect('wins an issue nobody claimed, puts the label in-progress on it and answers the run and its expiry', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;
      const outcome = yield* claimAs('run-a');
      const held = yield* fakeRepository.issue;

      assertSuccess(outcome, {
        run: 'run-a',
        until: DateTime.add(NOON, {
          minutes: 120,
        }),
      });
      assert.deepStrictEqual(held.labels, ['in-progress']);

      assert.deepStrictEqual(
        Array.map(held.comments, (comment) => {
          return Option.map(claimMarkerOf(comment.body), (marker) => {
            return [marker.run, marker.ttlMinutes, Predicate.isNotUndefined(marker.attempt)];
          });
        }),
        [Option.some(['run-a', 120, true])],
      );
    });
  });

  it.effect('waits the settle delay on the clock before it lists the claims and decides', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      const fiber = yield* forkUntilSleeping(
        claimTask({
          issue: ISSUE,
          repository: REPOSITORY,
          run: 'run-a',
          ttlMinutes: 30,
        }),
        SETTLE_DELAY,
      );

      const beforeDelay = yield* fakeRepository.writes;

      yield* TestClock.adjust(Duration.subtract(SETTLE_DELAY, Duration.millis(1)));

      const justBefore = yield* fakeRepository.writes;

      yield* TestClock.adjust(Duration.millis(1));
      yield* Fiber.join(fiber);

      const afterDelay = yield* fakeRepository.writes;

      assert.deepStrictEqual(beforeDelay, [`POST repos/${REPOSITORY}/issues/${ISSUE}/comments`]);
      assert.lengthOf(justBefore, 1);
      assert.include(afterDelay, `POST repos/${REPOSITORY}/issues/${ISSUE}/labels`);
    });
  });

  it.effect('refuses a second run while the first run’s claim is live, deletes only the claim it posted and names the holder', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;
      const first = yield* claimAs('run-a');
      const second = yield* claimAs('run-b');
      const ids = yield* commentIdsOf(fakeRepository);

      assert.isTrue(Result.isSuccess(first));
      assertFailure(second, 'Run run-a holds issue #7 until 2026-01-01T14:00:00.000Z.');
      assert.deepStrictEqual(ids, [100]);
    });
  });

  it.effect('frees the task of a run that died once its claim expired, and sweeps the expired claim away', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-dead', 5);

      const early = yield* claimAs('run-b');

      yield* TestClock.adjust(Duration.minutes(5));

      const late = yield* claimAs('run-b');
      const ids = yield* commentIdsOf(fakeRepository);

      assert.isTrue(Result.isFailure(early));
      assert.isTrue(Result.isSuccess(late));
      assert.deepStrictEqual(ids, [102]);
    });
  });

  it.effect('renews the claim of the holder, which then holds until the end of the newer claim', () => {
    return Effect.gen(function* () {
      yield* atNoon;
      yield* claimAs('run-a', 30);
      yield* TestClock.adjust(Duration.minutes(10));

      const renewed = yield* claimAs('run-a', 60);

      assertSuccess(renewed, {
        run: 'run-a',
        until: DateTime.add(NOON, {
          minutes: 70,
          seconds: 3,
        }),
      });
    });
  });

  it.effect('keeps the older claims of a run whose renewal loses, and deletes the renewal', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a', 30);
      yield* fakeRepository.claimComment(OWNER, {
        run: 'run-b',
        ttlMinutes: 30,
      });

      const renewed = yield* claimAs('run-a', 30);
      const ids = yield* commentIdsOf(fakeRepository);

      assert.isTrue(Result.isFailure(renewed));
      assert.deepStrictEqual(ids, [100, 101]);
    });
  });

  it.effect('counts only the owner’s comments with a marker that decodes as claims', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* fakeRepository.claimComment('somebody', {
        run: 'run-x',
        ttlMinutes: 120,
      });
      yield* fakeRepository.comment(OWNER, '<!-- agent-kit:claim {"run":"run-y"} -->');
      yield* fakeRepository.comment(OWNER, 'Claimed by run `run-z` for 120 minutes.');

      const outcome = yield* claimAs('run-a');
      const ids = yield* commentIdsOf(fakeRepository);

      assert.isTrue(Result.isSuccess(outcome));
      assert.lengthOf(ids, 4);
    });
  });

  it.effect('deletes the expired claims of anyone where it wins, and leaves the live claims of its own run', () => {
    return Effect.gen(function* () {
      yield* atNoon;

      const fakeRepository = yield* FakeRepository;

      yield* claimAs('run-a', 5);
      yield* TestClock.adjust(Duration.minutes(2));
      yield* claimAs('run-a', 60);
      yield* TestClock.adjust(Duration.minutes(10));
      yield* claimAs('run-a', 60);

      const ids = yield* commentIdsOf(fakeRepository);

      assert.deepStrictEqual(ids, [101, 102]);
    });
  });
});
