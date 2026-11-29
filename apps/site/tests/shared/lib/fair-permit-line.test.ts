import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Function, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { drawTicket, fairPermitLine, type PermitLine, permitLine, runInLine } from '#src/shared/lib/fair-permit-line.ts';

/**
 * The longest a request waits in the lines under test, in milliseconds.
 */
const MAX_WAIT_MILLIS = 1000;

/**
 * The age in milliseconds past which a ticket is stale in the lines under test.
 */
const STALE_AGE_MILLIS = 5000;

/**
 * The options of a line of `permits` permits.
 */
const optionsOf = (permits: number) => {
  return {
    checkInterval: Duration.millis(50),
    maxWait: Duration.millis(MAX_WAIT_MILLIS),
    permits,
    staleAge: Duration.millis(STALE_AGE_MILLIS),
  };
};

/**
 * A line of one permit whose first ticket belongs to a request that stopped running while it waited: it drew the
 * ticket and never checks it.
 */
const stoppedRequestLine = Effect.tap(permitLine(optionsOf(1)), drawTicket);

/**
 * Runs work under `line` as a request that gives `'busy'` when its wait runs out.
 */
const underPermitOf = (line: PermitLine) => {
  return <Value, Failure, Requirements>(work: Effect.Effect<Value, Failure, Requirements>) => {
    return runInLine(line, {
      busy: Function.constant('busy'),
      work,
    });
  };
};

/**
 * Builds a fresh line of `permits` permits and the runner of work under it, which fails with `'busy'` when the wait
 * outlasts the maximum wait.
 */
const freshRunner = (permits: number) => {
  return Effect.map(fairPermitLine(optionsOf(permits)), (line) => {
    return line.withPermit(Function.constant('busy'));
  });
};

describe('Fair permit line', () => {
  it.effect('runs work once a permit is free', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      const result = yield* underPermit(Effect.succeed('done'));

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('serves waiting requests in the order they arrived', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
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

      yield* TestClock.adjust(Duration.millis(25));
      yield* Fiber.interrupt(holder);
      yield* TestClock.adjust(Duration.millis(10));
      const beforeFirstChecks = yield* Ref.get(served);
      yield* TestClock.adjust(Duration.millis(300));
      yield* Fiber.joinAll(waiting);
      const order = yield* Ref.get(served);

      assert.deepStrictEqual([beforeFirstChecks, order], [[], ['first', 'second', 'third']]);
    });
  });

  it.effect('fails a request with the busy failure at its first check past the maximum wait', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const settled = yield* Ref.make(false);
      const waiting = yield* Effect.succeed('done').pipe(underPermit, Effect.flip, Effect.ensuring(Ref.set(settled, true)), Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(MAX_WAIT_MILLIS));
      const settledAtTheBound = yield* Ref.get(settled);
      assert.isFalse(settledAtTheBound);
      yield* TestClock.adjust(Duration.millis(50));
      const failure = yield* Fiber.join(waiting);

      assert.strictEqual(failure, 'busy');
    });
  });

  it.effect('lets a waiting request take the permit at its next check after the work holding it ends', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const waiting = yield* Effect.succeed('done').pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(100));
      yield* Fiber.interrupt(holder);
      yield* TestClock.adjust(Duration.millis(50));
      const result = yield* Fiber.join(waiting);

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('frees the permit when a waiting request gives up', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const waiting = yield* Effect.succeed('done').pipe(underPermit, Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(MAX_WAIT_MILLIS + 50));
      yield* Fiber.join(waiting);
      yield* Fiber.interrupt(holder);
      const result = yield* underPermit(Effect.succeed('done'));

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('lets the next waiting request take the permit when the request ahead of it in line is interrupted', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const ahead = yield* Effect.succeed('done').pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(10));
      const behind = yield* Effect.succeed('done').pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(100));
      yield* Fiber.interrupt(ahead);
      yield* Fiber.interrupt(holder);
      yield* TestClock.adjust(Duration.millis(50));
      const result = yield* Fiber.join(behind);

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('releases the permit when the work holding it is interrupted', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      const holder = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;
      yield* Fiber.interrupt(holder);

      const result = yield* underPermit(Effect.succeed('done'));

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('keeps the ticket of the request holding the permit until its age passes the stale age', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      yield* TestClock.adjust(Duration.millis(STALE_AGE_MILLIS));
      const ran = yield* Ref.make(false);
      const waiting = yield* Ref.set(ran, true).pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;
      const pending = yield* Ref.get(ran);
      yield* Fiber.interrupt(waiting);

      assert.isFalse(pending);
    });
  });

  it.effect('lets a request take the permit once the ticket of the request holding it is stale', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      yield* TestClock.adjust(Duration.millis(STALE_AGE_MILLIS + 1));
      const waiting = yield* Effect.succeed('done').pipe(underPermit, Effect.forkScoped);
      const result = yield* Fiber.join(waiting);

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('ages a ticket on the monotonic clock, so a wall clock that steps backwards does not keep it current', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(1);
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      yield* TestClock.setTime(-STALE_AGE_MILLIS * 2);
      yield* TestClock.adjust(Duration.millis(STALE_AGE_MILLIS + 1));
      const fresh = yield* Effect.succeed('done').pipe(underPermit, Effect.forkScoped);
      const result = yield* Fiber.join(fresh);

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('runs as many requests at once as the line has permits', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(2);
      const first = yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const thirdRan = yield* Ref.make(false);
      const third = yield* Ref.set(thirdRan, true).pipe(underPermit, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(100));
      const whileFull = yield* Ref.get(thirdRan);
      yield* Fiber.interrupt(first);
      yield* TestClock.adjust(Duration.millis(50));
      yield* Fiber.join(third);
      const afterRelease = yield* Ref.get(thirdRan);

      assert.deepStrictEqual([whileFull, afterRelease], [false, true]);
    });
  });

  it.effect('runs a request at once while a permit of a several-permit line is free', () => {
    return Effect.gen(function* () {
      const underPermit = yield* freshRunner(2);
      yield* Effect.never.pipe(underPermit, Effect.forkScoped);
      yield* Effect.yieldNow;

      const result = yield* underPermit(Effect.succeed('done'));

      assert.strictEqual(result, 'done');
    });
  });

  it.effect('frees the line of a ticket whose request stopped while it waited once the ticket is older than the maximum wait and a check interval', () => {
    return Effect.gen(function* () {
      const line = yield* stoppedRequestLine;
      const underPermit = underPermitOf(line);

      const behind = yield* Effect.succeed('done').pipe(underPermit, Effect.flip, Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(MAX_WAIT_MILLIS + 100));
      const failure = yield* Fiber.join(behind);

      const next = yield* Effect.succeed('done').pipe(underPermit, Effect.forkScoped);
      const result = yield* Fiber.join(next);

      assert.deepStrictEqual([failure, result], ['busy', 'done']);
    });
  });

  it.effect('keeps the ticket of a stopped request that has not waited the maximum wait yet ahead of the requests behind it', () => {
    return Effect.gen(function* () {
      const line = yield* stoppedRequestLine;

      const ran = yield* Ref.make(false);
      yield* Ref.set(ran, true).pipe(underPermitOf(line), Effect.forkScoped);
      yield* TestClock.adjust(Duration.millis(MAX_WAIT_MILLIS / 2));
      const behindRan = yield* Ref.get(ran);

      assert.isFalse(behindRan);
    });
  });
});
