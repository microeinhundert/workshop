import { TestHost } from '@effect/ui/testing';
import { Array, Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * Waits a millisecond on the real clock, a turn of the event loop in which Promise work outside the test scheduler can
 * come back.
 */
const realTurn = Duration.millis(1).pipe(Effect.sleep, TestClock.withLive);

/**
 * The most settles `settledRuns` takes before it fails the test.
 */
const MOST_SETTLES = 500;

/**
 * Whether the tree has no in-flight work left.
 */
const isSettled = (pending: () => readonly unknown[]) => {
  return Array.isReadonlyArrayEmpty(pending());
};

/**
 * Fails the test as a defect when the tree still has in-flight work after the last settle.
 */
const requireSettled = (pending: () => readonly unknown[]) => {
  return Effect.suspend(() => {
    if (isSettled(pending)) {
      return Effect.void;
    }

    return Effect.die(`settledRuns: ${pending().length} Command runs, fetches or loads still in flight after ${MOST_SETTLES} settles`);
  });
};

/**
 * Settles the test host until the tree whose in-flight work `pending` reads has no Command run, fetch or load left,
 * with a turn of the real clock between settles. `TestHost.settle` grants Promise work outside the scheduler only a few
 * macrotasks, which a call that runs the image codecs can outlast on a loaded machine. Work still in flight after the
 * last settle fails the test as a defect that says so.
 */
export const settledRuns = (pending: () => readonly unknown[]) => {
  return TestHost.settle.pipe(
    Effect.andThen(realTurn),
    Effect.repeat({
      times: MOST_SETTLES - 1,
      until: () => {
        return isSettled(pending);
      },
    }),
    Effect.andThen(requireSettled(pending)),
  );
};
