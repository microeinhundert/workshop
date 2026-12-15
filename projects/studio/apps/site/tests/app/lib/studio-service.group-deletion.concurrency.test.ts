import { assert, layer } from '@effect/vitest';
import { answerAlways, answerNext, recordedCalls } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Function, Option, Queue } from 'effect';
import { TestClock } from 'effect/testing';

import { MEMBER_DELETION_CONCURRENCY } from '#src/features/generations/lib/generation-deletion.ts';
import { DELETION_TIMEOUT } from '#src/shared/model/deletion-windows.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { startedGroup } from '#tests/helpers/application-scenarios.ts';
import { endedWithin, takenWithin } from '#tests/helpers/bounded-waits.ts';

/**
 * How long the bucket takes to remove one image, on the test clock.
 */
const REMOVAL_TIME = Duration.seconds(20);

/**
 * Makes every removal of an image take `REMOVAL_TIME` of the test clock, and answers the queue that gets one entry
 * for each removal that starts.
 */
const slowRemovals = Effect.fn('slowRemovals')(function* () {
  const applicationFixture = yield* ApplicationFixture;
  const services = yield* Effect.context();
  const started = yield* Queue.unbounded<void>();

  answerAlways(applicationFixture.ports.bucket.deletes, () => {
    return Effect.runPromiseWith(services)(Queue.offer(started, undefined).pipe(Effect.andThen(Effect.sleep(REMOVAL_TIME))));
  });

  return started;
});

/**
 * Starts a group of twelve members, more than the `MEMBER_DELETION_CONCURRENCY` that are deleted at once.
 */
const startedGroupOfTwelve = Effect.fn('startedGroupOfTwelve')(function* () {
  const setup = yield* startedGroup(12);

  yield* Effect.forEach(
    Array.range(1, 3),
    () => {
      return setup.app.submitGroup({
        ...setup.ref,
        count: 12,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return setup;
});

/**
 * Makes the first `count` removals of an image hang and every later one succeed at once, and answers the queue that
 * gets one entry for each removal that hangs.
 */
const firstRemovalsHanging = Effect.fn('firstRemovalsHanging')(function* (count: number) {
  const applicationFixture = yield* ApplicationFixture;
  const services = yield* Effect.context();
  const started = yield* Queue.unbounded<void>();

  Array.forEach(Array.range(1, count), () => {
    answerNext(applicationFixture.ports.bucket.deletes, () => {
      return Effect.runPromiseWith(services)(Queue.offer(started, undefined).pipe(Effect.andThen(Effect.never)));
    });
  });

  return started;
});

/**
 * Lets the fibers that are ready run, so a start or an end that would follow the last step has happened before the
 * test looks: the removals of the stubs only sleep on the test clock or never end, so nothing waits on real time.
 */
const settled = Effect.forEach(Array.range(1, 20), Function.constant(Effect.yieldNow), {
  concurrency: 1,
  discard: true,
});

/**
 * Whether the fiber ends before the given steps are done.
 */
const hasEndedBy = (fiber: Fiber.Fiber<unknown, unknown>, steps: Effect.Effect<unknown>) => {
  return Effect.raceFirst(Fiber.await(fiber).pipe(Effect.as(true)), steps.pipe(Effect.as(false)));
};

layer(applicationLayer, {
  buildPerTest: true,
})('Generation group deletion concurrency', (it) => {
  it.effect('deletes the members of a group several at a time, taking as long as its rounds of removals', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroupOfTwelve();
      const started = yield* slowRemovals();

      const deleting = yield* Effect.forkChild(app.deleteGroup(ref));
      const firstRound = yield* takenWithin(started, MEMBER_DELETION_CONCURRENCY);
      yield* settled;
      const beyondFirstRound = yield* Queue.size(started);
      yield* TestClock.adjust(REMOVAL_TIME);
      const secondRound = yield* takenWithin(started, 12 - MEMBER_DELETION_CONCURRENCY);
      yield* TestClock.adjust(REMOVAL_TIME);
      const ended = yield* endedWithin(deleting);

      assert.isTrue(Option.isSome(firstRound));
      assert.strictEqual(beyondFirstRound, 0);
      assert.isTrue(Option.isSome(secondRound));
      assert.isTrue(Option.isSome(ended));
      const deletion = yield* Fiber.join(deleting);
      assert.strictEqual(deletion.count, 12);
    });
  });

  it.effect('deletes every other member of a group whose first round of removals hangs, then fails after one removal timeout', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroupOfTwelve();
      const { ports } = yield* ApplicationFixture;
      const started = yield* firstRemovalsHanging(MEMBER_DELETION_CONCURRENCY);

      const deleting = yield* app.deleteGroup(ref).pipe(Effect.flip, Effect.forkChild);

      const firstRound = yield* takenWithin(started, MEMBER_DELETION_CONCURRENCY);
      assert.isTrue(Option.isSome(firstRound));
      yield* TestClock.adjust(Duration.subtract(DELETION_TIMEOUT, Duration.millis(1)));
      const endedEarly = yield* hasEndedBy(deleting, settled);
      assert.isFalse(endedEarly);
      yield* TestClock.adjust(Duration.millis(1));

      const ended = yield* endedWithin(deleting);
      assert.isTrue(Option.isSome(ended));
      const failure = yield* Fiber.join(deleting);
      const members = yield* ports.groupMemberships.members(ref);
      const removals = recordedCalls(ports.bucket.deletes);
      assert.strictEqual(failure._tag, 'OperationError');
      assert.strictEqual(removals.length, 12);
      assert.isTrue(
        Array.every(members, (member) => {
          return member.isDeleted;
        }),
      );
    });
  });
});
