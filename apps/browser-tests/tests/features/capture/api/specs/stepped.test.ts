import { assert, describe, it } from '@effect/vitest';
import { Array, type Context, Deferred, Effect, Fiber, MutableRef } from 'effect';

import { type Runner, type Step, steppedBy } from '#src/features/capture/api/specs/stepped.ts';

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

/**
 * The runner a case hands `steppedBy`: it runs the stepped Effect over the case's own context, so it keeps the case's
 * services and clock, and interrupts it when the promise awaiting it is aborted.
 */
const runnerIn = (services: Context.Context<never>, signal: AbortSignal): Runner<never> => {
  return (effect) => {
    return Effect.runPromiseWith(services)(effect, {
      signal,
    });
  };
};

describe('A step of a capture', () => {
  it.effect('is open while its Effect runs and closed after', () => {
    return Effect.gen(function* () {
      const { open, step } = recordingStep();
      const services = yield* Effect.context();

      const seen = yield* Effect.promise((signal) => {
        return steppedBy(step, runnerIn(services, signal))('load /groups', open);
      });

      const after = yield* open;

      assert.deepStrictEqual([seen, after], [['load /groups'], []]);
    });
  });

  it.effect('names the innermost step of a nested one while its Effect is still blocked', () => {
    return Effect.gen(function* () {
      const { open, step } = recordingStep();
      const release = yield* Deferred.make<void>();
      const services = yield* Effect.context();

      const running = yield* Effect.forkChild(
        Effect.promise((signal) => {
          return step('screenshot groups at 390 px', () => {
            return steppedBy(step, runnerIn(services, signal))('settle the images of groups at 390 px', Deferred.await(release));
          });
        }),
        {
          startImmediately: true,
        },
      );

      const whileBlocked = yield* open;

      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(running);

      const after = yield* open;

      assert.deepStrictEqual([whileBlocked, after], [['screenshot groups at 390 px', 'settle the images of groups at 390 px'], []]);
    });
  });
});
