import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function } from 'effect';
import { TestClock } from 'effect/testing';

import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';

/**
 * Builds a fresh codec permit and the runner of codec work under it, which fails with `busy` when the permit stays
 * taken.
 */
const freshRunner = Effect.map(CodecPermit.make, (permit) => {
  return permit.withPermit(Function.constant('busy'));
});

/**
 * The age in milliseconds past which a ticket is stale: the wait, one check interval, the I/O bound and the codec work.
 */
const STALE_TICKET_MILLIS = 45_050;

describe('Image codec permit', () => {
  it.effect('fails a request with its busy failure at its first check after other codec work held the permit for ten seconds', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(Duration.seconds(10));
      assert.isUndefined(waiting.pollUnsafe());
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
      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;
      const pending = waiting.pollUnsafe();
      yield* Fiber.interrupt(waiting);

      yield* TestClock.adjust(Duration.millis(1));
      const control = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      const result = yield* Fiber.join(control);

      assert.deepStrictEqual([pending, result], [undefined, 'decoded']);
    });
  });

  it.effect('admits one request at a time', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const second = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.seconds(1));

      assert.isUndefined(second.pollUnsafe());
    });
  });
});
