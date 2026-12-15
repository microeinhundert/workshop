import { assert, layer } from '@effect/vitest';
import { answerAlways } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Fiber, Queue } from 'effect';
import { TestClock } from 'effect/testing';

import { MEMBER_DELETION_CONCURRENCY } from '#src/features/generations/lib/generation-deletion.ts';
import { MAX_GROUP_MEMBERS } from '#src/features/generations/model/group-request.ts';
import { DELETION_TIMEOUT } from '#src/shared/model/deletion-windows.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { startedGroup } from '#tests/helpers/application-scenarios.ts';
import { seedMembers } from '#tests/helpers/seeded-group-members.ts';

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
 * Makes every removal of an image hang, and answers the queue that gets one entry for each removal that starts.
 */
const hangingRemovals = Effect.fn('hangingRemovals')(function* () {
  const applicationFixture = yield* ApplicationFixture;
  const services = yield* Effect.context();
  const started = yield* Queue.unbounded<void>();

  answerAlways(applicationFixture.ports.bucket.deletes, () => {
    return Effect.runPromiseWith(services)(Queue.offer(started, undefined).pipe(Effect.andThen(Effect.never)));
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

layer(applicationLayer, {
  buildPerTest: true,
})('Generation group deletion concurrency', (it) => {
  it.effect('deletes the members of a group several at a time, taking as long as its rounds of removals', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroupOfTwelve();
      const started = yield* slowRemovals();

      const deleting = yield* Effect.forkChild(app.deleteGroup(ref));
      yield* Queue.takeN(started, MEMBER_DELETION_CONCURRENCY);
      yield* TestClock.adjust(REMOVAL_TIME);
      yield* Queue.takeN(started, 12 - MEMBER_DELETION_CONCURRENCY);
      yield* TestClock.adjust(REMOVAL_TIME);

      const deletion = yield* Fiber.join(deleting);
      assert.strictEqual(deletion.count, 12);
    });
  });

  it.effect('fails the deletion of the most members a group keeps, whose removals all hang, after one removal timeout, without starting a removal beyond the first round', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);
      yield* seedMembers(ref, MAX_GROUP_MEMBERS);
      const started = yield* hangingRemovals();

      const ended = yield* Deferred.make<void>();

      const deleting = yield* app.deleteGroup(ref).pipe(Effect.flip, Effect.ensuring(Deferred.succeed(ended, undefined)), Effect.forkChild);

      yield* Queue.takeN(started, MEMBER_DELETION_CONCURRENCY);
      yield* TestClock.adjust(Duration.subtract(DELETION_TIMEOUT, Duration.millis(1)));
      const endedEarly = yield* Deferred.isDone(ended);
      assert.isFalse(endedEarly);
      yield* TestClock.adjust(Duration.millis(1));

      const failure = yield* Fiber.join(deleting);
      const startedBeyondFirstRound = yield* Queue.size(started);
      assert.strictEqual(failure._tag, 'OperationError');
      assert.strictEqual(startedBeyondFirstRound, 0);
    });
  });
});
