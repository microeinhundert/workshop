import { Deferred, Effect } from 'effect';

import { inRealTime } from '#src/shared/lib/real-time.ts';

/**
 * A signal that a step of the code under test has started, named as `step`, which a stand-in gives and the test waits
 * for: what the stand-in runs to `give` it, and `started`, which ends once it is given and fails the test with a defect
 * that names the step where that takes too long. A test of what a deadline does to a step waits for it before it moves
 * the test clock past the deadline, since the deadline is pending long before the step starts.
 */
export const startSignal = Effect.fnUntraced(function* (step: string) {
  const given = yield* Deferred.make<void>();

  return {
    give: Deferred.succeed(given, undefined),
    started: Deferred.await(given).pipe(inRealTime(`The start of ${step}`)),
  };
});
