import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { CodecPermit, STALE_TICKET_AGE } from '#src/shared/api/image-codec-permit.ts';

/**
 * Builds a fresh codec permit and the runner of codec work under it, which fails with `busy` when the permit stays
 * taken.
 */
const freshRunner = Effect.map(CodecPermit.make, (permit) => {
  return permit.withPermit(Function.constant('busy'));
});

/**
 * The age in milliseconds past which a ticket is stale.
 */
const STALE_TICKET_MILLIS = Duration.toMillis(STALE_TICKET_AGE);

describe('Image codec permit', () => {
  it.effect('fails a request with its busy failure at its first check after other codec work held the permit for ten seconds', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const settled = yield* Ref.make(false);
      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.flip, Effect.ensuring(Ref.set(settled, true)), Effect.forkScoped);
      yield* TestClock.adjust(Duration.seconds(10));
      const settledAtTenSeconds = yield* Ref.get(settled);
      assert.isFalse(settledAtTenSeconds);
      yield* TestClock.adjust(Duration.millis(50));
      const failure = yield* Fiber.join(waiting);

      assert.strictEqual(failure, 'busy');
    });
  });

  it.effect('keeps the ticket of the request holding the permit current until the wait, the I/O bound and the codec work have passed', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      yield* TestClock.adjust(STALE_TICKET_MILLIS);
      const ran = yield* Ref.make(false);
      const waiting = yield* Ref.set(ran, true).pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;
      const pending = yield* Ref.get(ran);
      yield* Fiber.interrupt(waiting);

      yield* TestClock.adjust(Duration.millis(1));
      const control = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      const result = yield* Fiber.join(control);

      assert.deepStrictEqual([pending, result], [false, 'decoded']);
    });
  });

  it.effect('admits one request at a time', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const ran = yield* Ref.make(false);
      yield* Ref.set(ran, true).pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.seconds(1));
      const secondRan = yield* Ref.get(ran);

      assert.isFalse(secondRan);
    });
  });
});
