import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Function, Layer, MutableRef } from 'effect';

import { type Step, steppedBy } from '#src/features/capture/api/specs/stepped.ts';

/**
 * A stand-in for `test.step` that keeps the titles of the steps that are open, outermost first, as Playwright's report
 * of a timed-out test names them.
 */
const recordingStep = () => {
  const open = MutableRef.make<readonly string[]>([]);

  /**
   * Opens the step, runs the body inside it and closes the step when the body ends or fails.
   */
  const step: Step = (title, body) => {
    const opened = Effect.sync(() => {
      MutableRef.update(open, Array.append(title));
    });

    const closed = Effect.sync(() => {
      MutableRef.update(open, Array.dropRight(1));
    });

    return Effect.runPromise(
      Effect.acquireUseRelease(
        opened,
        () => {
          return Effect.promise(body);
        },
        Function.constant(closed),
      ),
    );
  };

  return {
    open: Effect.sync(() => {
      return MutableRef.get(open);
    }),
    step,
  };
};

/**
 * What an Effect of the capture sees of the open steps and then waits on without end until its own limit.
 */
const hangingAfterReading = Effect.fnUntraced(function* (open: Effect.Effect<readonly string[]>) {
  const titles = yield* open;

  yield* Effect.timeoutOption(Effect.never, Duration.millis(20));

  return titles;
});

layer(Layer.empty, {
  excludeTestServices: true,
})('A step of a capture', (it) => {
  it.effect('is open while its Effect runs and closed after', () => {
    return Effect.gen(function* () {
      const { open, step } = recordingStep();

      const seen = yield* Effect.promise(() => {
        return steppedBy(step)('load /groups', open);
      });

      const after = yield* open;

      assert.deepStrictEqual(seen, ['load /groups']);
      assert.deepStrictEqual(after, []);
    });
  });

  it.effect('names the innermost step of a nested one for an Effect that does not end', () => {
    return Effect.gen(function* () {
      const { open, step } = recordingStep();
      const stepped = steppedBy(step);

      const hung = yield* Effect.promise(() => {
        return step('screenshot groups at 390 px', () => {
          return stepped('settle the images of groups at 390 px', hangingAfterReading(open));
        });
      });

      assert.deepStrictEqual(hung, ['screenshot groups at 390 px', 'settle the images of groups at 390 px']);
    });
  });
});
