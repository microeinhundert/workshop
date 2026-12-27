import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Function, Schedule, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { UpdateState } from '#src/features/install/model/update-state.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';

/**
 * How long, on the real clock, a test waits between two looks at the test clock.
 */
const POLL = Duration.millis(2);

/**
 * The states of an installation's update until one is ready.
 */
export const updatesToReady = ({ updates }: VersionInstall) => {
  return updates.pipe(Stream.takeUntil(UpdateState.guards.Ready), Stream.runCollect, inRealTime('the update'));
};

/**
 * The states of an installation's update from when it looks for one until it rests again without one.
 */
export const updatesToRest = ({ updates }: VersionInstall) => {
  return updates.pipe(Stream.dropWhile(UpdateState.guards.Idle), Stream.takeUntil(UpdateState.guards.Idle), Stream.runCollect, inRealTime('the look for an update'));
};

/**
 * The state of an installation's update now.
 */
export const updateNow = ({ updates }: VersionInstall) => {
  return Stream.runHead(updates);
};

/**
 * The kinds of some states of an update, each once where it repeats.
 */
export const updateKindsOf = (states: readonly UpdateState[]) => {
  return Array.dedupeAdjacent(
    Array.map(states, ({ _tag }) => {
      return _tag;
    }),
  );
};

/**
 * Waits until an installation has done what it does now and looks for an update again after exactly this long, on the
 * test clock. The deadlines of its requests are far shorter, and none of them counts.
 */
export const untilNextLook = Effect.fnUntraced(function* (wait: Duration.Duration) {
  const clock = yield* TestClock.testClockWith(Effect.succeed);

  const isWaiting = Effect.sync(() => {
    const { sleeps, timestamp } = clock.stateUnsafe();

    return Array.some(sleeps, ([end]) => {
      return end === timestamp + Duration.toMillis(wait);
    });
  });

  yield* isWaiting.pipe(
    Effect.repeat({
      schedule: Schedule.spaced(POLL),
      until: Function.identity<boolean>,
    }),
    inRealTime(`the wait of ${Duration.format(wait)} for the next look`),
  );
});
