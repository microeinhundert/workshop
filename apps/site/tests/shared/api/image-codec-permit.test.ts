import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Function, Ref, Result } from 'effect';
import { TestClock } from 'effect/testing';

import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';

/**
 * Builds a fresh codec permit, whose line no other test shares.
 */
const freshPermit = CodecPermit.make;

/**
 * Builds a fresh codec permit and the runner of codec work under it, which fails with `busy` when the permit stays
 * taken.
 */
const freshRunner = Effect.map(freshPermit, (permit) => {
  return permit.withPermit(Function.constant('busy'));
});

/**
 * How many short requests arrive one after another while an older request waits, enough to outlast its ten-second wait.
 */
const SHORT_REQUESTS = 210;

/**
 * The age in milliseconds past which a ticket is stale: the wait, one check interval, the I/O bound and the codec work.
 */
const STALE_TICKET_MILLIS = 45_050;

/**
 * Codec work that takes `millis` of the clock and then succeeds with `'decoded'`.
 */
const decodingFor = (millis: number) => {
  return Effect.as(Effect.sleep(Duration.millis(millis)), 'decoded');
};

describe('Image codec permit', () => {
  it.effect('runs codec work once the permit is free', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      const result = yield* underPermit(Effect.succeed('decoded'));

      assert.strictEqual(result, 'decoded');
    });
  });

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

  it.effect('lets a waiting request take the permit at its next check after the work holding it ends', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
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
      const underPermit = yield* freshRunner;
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

  it.effect('serves waiting requests in the order they arrived once the work holding the permit ends', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      const served = yield* Ref.make<readonly string[]>([]);
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const waiting = yield* Effect.forEach(
        ['first', 'second', 'third'],
        (name) => {
          return Effect.gen(function* () {
            const request = yield* Ref.update(served, Array.append(name)).pipe(underPermit, Effect.forkScoped);
            yield* TestClock.adjust(Duration.millis(10));

            return request;
          });
        },
        {
          concurrency: 1,
        },
      );

      yield* TestClock.adjust(Duration.millis(1025));
      yield* Fiber.interrupt(holder);
      yield* TestClock.adjust(Duration.millis(100));
      yield* Fiber.joinAll(waiting);
      const order = yield* Ref.get(served);

      assert.deepStrictEqual(order, ['first', 'second', 'third']);
    });
  });

  it.effect('lets a waiting request take the permit ahead of the short requests that keep arriving after it', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* decodingFor(40).pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.result, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(40));

      const arriving = yield* Effect.forEach(
        Array.range(1, SHORT_REQUESTS),
        () => {
          return Effect.gen(function* () {
            const request = yield* decodingFor(20).pipe(underPermit, Effect.result, Effect.forkScoped);
            yield* TestClock.adjust(Duration.millis(50));

            return request;
          });
        },
        {
          concurrency: 1,
        },
      );

      yield* TestClock.adjust(Duration.seconds(10));
      const waited = yield* Fiber.join(waiting);
      const arrived = yield* Fiber.joinAll(arriving);

      assert.deepStrictEqual(waited, Result.succeed('decoded'));
      assert.isTrue(Array.every(arrived, Result.isSuccess));
    });
  });

  it.effect('lets the next waiting request take the permit when the request ahead of it in line is interrupted', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const ahead = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(10));
      const behind = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(100));
      yield* Fiber.interrupt(ahead);
      yield* Fiber.interrupt(holder);
      yield* TestClock.adjust(Duration.millis(50));
      const result = yield* Fiber.join(behind);

      assert.strictEqual(result, 'decoded');
    });
  });

  it.effect('keeps the ticket of the request holding the permit current until its age passes the stale age', () => {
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

  it.effect('lets a request take the permit once the ticket of the request holding it is stale', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      yield* TestClock.adjust(STALE_TICKET_MILLIS + 1);
      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      const result = yield* Fiber.join(waiting);

      assert.strictEqual(result, 'decoded');
    });
  });

  it.effect('keeps a ticket current when the wall clock steps backwards', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner;
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      yield* TestClock.adjust(Duration.seconds(1));
      yield* TestClock.setTime(-STALE_TICKET_MILLIS * 2);
      const waiting = yield* Effect.succeed('decoded').pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      assert.isUndefined(waiting.pollUnsafe());
    });
  });
});
