import { Duration, Effect, MutableRef, Option, Pull, Schedule } from 'effect';
import { Atom } from 'effect/reactivity';

import { type ComponentHandle, useState } from '#src/lib/component-atoms.ts';
import { onEvent } from '#src/lib/component-programs.ts';

/**
 * The pauses before a failed load is tried again, and how many tries there are: eight, each half again as long as the
 * last from one second, so a server busy with a screenful of previews gets about fifty seconds to catch up.
 */
const RETRY_SCHEDULE = Schedule.exponential(Duration.seconds(1), 1.5).pipe(
  Schedule.upTo({
    times: 8,
  }),
);

/**
 * How a load failure is handled: the schedule that paces the retries and ends them.
 */
interface LoadFailureOptions {
  readonly retrySchedule?: Schedule.Schedule<unknown, void>;
}

/**
 * A stepped retry schedule: each call sleeps for the next pause and ends with `Done` once the retries are spent.
 */
type RetryStep = (input: void) => Pull.Pull<unknown>;

/**
 * Steps a retry schedule across a component's failures: the step is made on the first failure and kept for the next
 * ones, so each failure moves the same schedule along.
 */
const retryStepper = (schedule: Schedule.Schedule<unknown, void>) => {
  const stepped = MutableRef.make(Option.none<RetryStep>());

  return Effect.gen(function* () {
    const saved = MutableRef.get(stepped);

    if (Option.isSome(saved)) {
      return saved.value;
    }

    const created = yield* Schedule.toStepWithSleep(schedule);
    MutableRef.set(stepped, Option.some(created));

    return created;
  });
};

/**
 * Tracks whether an element such as an image failed to load for good. `markFailed` is the mixin for the element: an
 * `error` event takes the element away for the schedule's next pause (`retrying` reads `true`) and then lets the
 * component render a fresh one, which makes the browser request its source again; once the schedule is spent,
 * `failed` reads `true` and the component can render a fallback instead.
 */
export const useLoadFailure = <Props>(handle: ComponentHandle<Props>, { retrySchedule = RETRY_SCHEDULE }: LoadFailureOptions = {}) => {
  const failed = useState(handle, false);
  const retrying = useState(handle, false);
  const nextStep = retryStepper(retrySchedule);

  const markFailed = onEvent(handle, 'error', () => {
    return Effect.gen(function* () {
      const step = yield* nextStep;
      yield* Atom.set(retrying.atom, true);

      yield* step().pipe(
        Effect.andThen(Atom.set(retrying.atom, false)),
        Pull.catchDone(() => {
          return Atom.set(failed.atom, true);
        }),
      );
    });
  });

  return {
    failed: failed.read,
    markFailed,
    retrying: retrying.read,
  };
};
