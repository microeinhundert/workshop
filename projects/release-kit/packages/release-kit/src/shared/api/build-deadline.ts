import { Clock, Duration, Effect, Function, Number, Option } from 'effect';

import { readOptionalVariable } from '#src/shared/api/environment-variable.ts';

/**
 * The variable the first steps of each job that builds write: when GitHub cancels the job (the `build-timeout` input),
 * in seconds since the epoch.
 */
const BUILD_ENDS_VARIABLE = 'RELEASE_KIT_BUILD_ENDS';

/**
 * What a command leaves of the job's time: enough to print why it was stopped, or to pack what it built.
 */
const RESERVE = Duration.minutes(5);

/**
 * The least a command gets, where the steps before it took the job's time.
 */
const LEAST = Duration.minutes(1);

/**
 * The fix of a command of the build that was stopped at {@link buildTimeLeft}.
 */
export const BUILD_TIMED_OUT_FIX = 'Where the build needs longer, give the release workflow a higher `build-timeout`, then rerun it; where the command hangs, run it by hand to see what it waits for.';

/**
 * How long a command of the build may take before it is stopped: what is left of the build job but {@link RESERVE},
 * since GitHub cancels a job at its limit without a word and the command's own failure names the fix; its usual limit
 * outside the workflow, where no job ends.
 */
export const buildTimeLeft = Effect.fn('buildTimeLeft')(function* (usual: Duration.Duration) {
  const ends = yield* readOptionalVariable(BUILD_ENDS_VARIABLE);
  const now = yield* Clock.currentTimeMillis;

  return Option.match(Option.flatMap(ends, Number.parse), {
    onNone: Function.constant(usual),
    onSome: (seconds) => {
      const left = Duration.toMillis(Duration.seconds(seconds)) - now - Duration.toMillis(RESERVE);

      return Duration.millis(Number.max(left, Duration.toMillis(LEAST)));
    },
  });
});
