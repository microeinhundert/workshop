import { assert, layer } from '@effect/vitest';
import { answerAlways } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Queue } from 'effect';
import { TestClock } from 'effect/testing';

import { MEMBER_DELETION_CONCURRENCY } from '#src/features/generations/lib/generation-deletion.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { startedGroup } from '#tests/helpers/application-scenarios.ts';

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
});
