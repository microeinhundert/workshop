import { Deferred, Duration, Effect, FileSystem, Function, Schedule } from 'effect';

import { inRealTime, REAL_WAIT_LIMIT } from '#src/shared/lib/real-time.ts';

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

/**
 * Waits until a file exists, which a real process or module writes to say that it has started: looks every 10
 * milliseconds of real time, and fails the test with a defect that names the file where it is not there within the
 * limit, four seconds where none is given.
 */
export const untilWritten = (file: string, limit: Duration.Duration = REAL_WAIT_LIMIT) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.exists(file);
  }).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(10)),
      until: Function.identity<boolean>,
    }),
    Effect.asVoid,
    inRealTime(`The writing of ${file}`, limit),
  );
};
