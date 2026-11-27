import { TestHost } from '@effect/ui/testing';
import { Array, Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * Waits a millisecond on the real clock, a turn of the event loop in which Promise work outside the test scheduler can
 * come back.
 */
const realTurn = TestClock.withLive(Effect.sleep(Duration.millis(1)));

/**
 * The most settles `settledRuns` takes before it gives up and leaves the step after it to fail.
 */
const MOST_SETTLES = 500;

/**
 * Settles the test host until the tree whose in-flight work `pending` reads has no Command run, fetch or load left,
 * with a turn of the real clock between settles. `TestHost.settle` grants Promise work outside the scheduler only a few
 * macrotasks, which a call that runs the image codecs can outlast on a loaded machine.
 */
export const settledRuns = (pending: () => readonly unknown[]) => {
  return TestHost.settle.pipe(
    Effect.andThen(realTurn),
    Effect.repeat({
      times: MOST_SETTLES,
      until: () => {
        return Array.isReadonlyArrayEmpty(pending());
      },
    }),
  );
};
