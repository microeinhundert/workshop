import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function } from 'effect';
import { TestClock } from 'effect/testing';

import { withCodecPermit } from '#src/shared/api/image-codec-permit.ts';

/**
 * Runs codec work under the permit, failing with `busy` when the permit stays taken.
 */
const underPermit = withCodecPermit(Function.constant('busy'));

describe('Image codec permit', () => {
  it.effect('runs codec work once the permit is free', () => {
    return Effect.gen(function* () {
      const result = yield* underPermit(Effect.succeed('decoded'));

      assert.strictEqual(result, 'decoded');
    });
  });

  it.effect('fails a request with its busy failure at its first check after other codec work held the permit for ten seconds', () => {
    return Effect.gen(function* () {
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

  it.effect('lets a waiting request take the permit at its next check after the work holding it ends', () => {
    return Effect.gen(function* () {
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.seconds(1));
      yield* Fiber.interrupt(holder);
      yield* TestClock.adjust(Duration.millis(50));
      const result = yield* Fiber.join(waiting);

      assert.strictEqual(result, 'decoded');
    });
  });

  it.effect('frees the permit when a waiting request gives up', () => {
    return Effect.gen(function* () {
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(10_050));
      yield* Fiber.join(waiting);
      yield* Fiber.interrupt(holder);
      const result = yield* underPermit(Effect.succeed('decoded'));

      assert.strictEqual(result, 'decoded');
    });
  });
});
