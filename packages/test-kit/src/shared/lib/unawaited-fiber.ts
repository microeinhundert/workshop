import { Effect, Fiber } from 'effect';

/**
 * Forks an effect whose join or interruption a test bounds with `inRealTime`. A fiber waits, as it ends, for every
 * child it forked with `Effect.forkChild`, so where the child cannot be interrupted, the test never ends and Vitest's
 * bare timeout hides the defect that names what hung. This fiber is no child of the test's: the end of the scope, the
 * test's own, interrupts it where it still runs and does not wait for it.
 */
export const forkUnawaited = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.acquireRelease(Effect.forkDetach(effect), (fiber) => {
    return Effect.forkDetach(Fiber.interrupt(fiber));
  });
};
