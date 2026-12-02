import { assert, describe, it } from '@effect/vitest';
import { Array, Deferred, Effect, Fiber, MutableRef } from 'effect';

import { type Step, steppedBy } from '#src/features/capture/api/specs/stepped.ts';

/**
 * A stand-in for `test.step` that keeps the titles of the steps that are open, outermost first, as Playwright's report
 * of a timed-out test names them: a step opens when it is called and closes when its body settles.
 */
const recordingStep = () => {
  const open = MutableRef.make<readonly string[]>([]);

  /**
   * Opens the step, runs the body inside it and closes the step when the body ends or fails.
   */
  const step: Step = (title, body) => {
    MutableRef.update(open, Array.append(title));

    return body().finally(() => {
      MutableRef.update(open, Array.dropRight(1));
    });
  };

  return {
    open: Effect.sync(() => {
      return MutableRef.get(open);
    }),
    step,
  };
};

describe('A step of a capture', () => {
  it.effect('is open while its Effect runs and closed after', () => {
    return Effect.gen(function* () {
      const { open, step } = recordingStep();

      const seen = yield* Effect.promise(() => {
        return steppedBy(step, Effect.runPromise)('load /groups', open);
      });

      const after = yield* open;

      assert.deepStrictEqual([seen, after], [['load /groups'], []]);
    });
  });

  it.effect('names the innermost step of a nested one while its Effect is still blocked', () => {
    return Effect.gen(function* () {
      const { open, step } = recordingStep();
      const release = yield* Deferred.make<void>();

      const running = yield* Effect.forkChild(
        Effect.promise(() => {
          return step('screenshot groups at 390 px', () => {
            return steppedBy(step, Effect.runPromise)('settle the images of groups at 390 px', Deferred.await(release));
          });
        }),
      );

      yield* Effect.yieldNow;

      const whileBlocked = yield* open;

      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(running);

      const after = yield* open;

      assert.deepStrictEqual([whileBlocked, after], [['screenshot groups at 390 px', 'settle the images of groups at 390 px'], []]);
    });
  });
});
