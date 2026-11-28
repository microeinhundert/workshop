import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function, MutableRef, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { afterFirstPaint } from '#src/app/ui/first-paint.ts';

/**
 * A frame schedule the test fires by hand, which records how often its frame was cancelled.
 */
const manualFrames = () => {
  const pending = MutableRef.make<Option.Option<() => void>>(Option.none());
  const cancels = MutableRef.make(0);

  return {
    cancels,
    fire: () => {
      Option.match(MutableRef.get(pending), {
        onNone: Function.constVoid,
        onSome: (resume) => {
          resume();
        },
      });
    },
    schedule: (resume: () => void) => {
      MutableRef.set(pending, Option.some(resume));

      return () => {
        MutableRef.increment(cancels);
      };
    },
  };
};

/**
 * Forks the wait for the first paint over a hand-fired frame schedule, and records when it is over.
 */
const forkWait = Effect.fnUntraced(function* () {
  const frames = manualFrames();
  const painted = MutableRef.make(false);

  const wait = yield* Effect.forkChild(
    afterFirstPaint(frames.schedule).pipe(
      Effect.andThen(
        Effect.sync(() => {
          MutableRef.set(painted, true);
        }),
      ),
    ),
  );

  return {
    frames,
    painted,
    wait,
  };
});

/**
 * Whether the wait is over once the scheduler has run everything it can.
 */
const isPainted = (painted: MutableRef.MutableRef<boolean>) => {
  return Effect.yieldNow.pipe(
    Effect.map(() => {
      return MutableRef.get(painted);
    }),
  );
};

describe('first paint', () => {
  it.effect('waits for the next frame and a timer task after it', () => {
    return Effect.gen(function* () {
      const { frames, painted, wait } = yield* forkWait();

      yield* TestClock.adjust(Duration.millis(1));
      const beforeFrame = yield* isPainted(painted);
      assert.isFalse(beforeFrame);

      frames.fire();
      const inFrame = yield* isPainted(painted);
      assert.isFalse(inFrame);

      yield* TestClock.adjust(Duration.millis(1));
      yield* Fiber.join(wait);
      assert.isTrue(MutableRef.get(painted));
      assert.strictEqual(MutableRef.get(frames.cancels), 0);
    });
  });

  it.effect('goes on without a frame in a tab that gets none, and cancels the frame', () => {
    return Effect.gen(function* () {
      const { frames, painted, wait } = yield* forkWait();

      yield* TestClock.adjust(Duration.millis(99));
      const beforeFallback = yield* isPainted(painted);
      assert.isFalse(beforeFallback);

      yield* TestClock.adjust(Duration.millis(1));
      yield* TestClock.adjust(Duration.millis(1));
      yield* Fiber.join(wait);
      assert.isTrue(MutableRef.get(painted));
      assert.strictEqual(MutableRef.get(frames.cancels), 1);
    });
  });
});
