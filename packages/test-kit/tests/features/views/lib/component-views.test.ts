import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { quiet, settled } from '#src/features/views/lib/component-views.ts';

describe('Component views', () => {
  it.effect('waits until a view shows what a test expects', () => {
    return Effect.gen(function* () {
      const polls = MutableRef.make(0);

      const waiting = yield* Effect.forkChild(
        settled('the third look', () => {
          return MutableRef.incrementAndGet(polls) === 3;
        }),
      );

      yield* TestClock.adjust(Duration.millis(20));
      yield* Fiber.join(waiting);

      assert.strictEqual(MutableRef.get(polls), 3);
    });
  });

  it.effect('fails naming what it waited for when the page never shows it', () => {
    return Effect.gen(function* () {
      const never = MutableRef.make(false);

      const waiting = yield* settled('the flag is raised', () => {
        return MutableRef.get(never);
      }).pipe(Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(Duration.seconds(2));
      const failure = yield* Fiber.join(waiting);

      assert.strictEqual(failure._tag, 'SettledTimedOut');
      assert.strictEqual(failure.waitedFor, 'the flag is raised');
      assert.include(failure.message, 'the flag is raised');
    });
  });

  it.effect('stops looking for something that does not happen after a short while', () => {
    return Effect.gen(function* () {
      const polls = MutableRef.make(0);

      const waiting = yield* Effect.forkChild(
        quiet(() => {
          MutableRef.increment(polls);

          return false;
        }),
      );

      yield* TestClock.adjust(Duration.seconds(1));
      yield* Fiber.join(waiting);

      assert.strictEqual(MutableRef.get(polls), 21);
    });
  });
});
