import { signalProcess } from '@microeinhundert/effect-kit';
import { DateTime, Duration, Effect, Option, Result, String } from 'effect';

import { processList } from '#src/features/engine-line/api/process-list.ts';
import { ProcessListUnanswered } from '#src/features/engine-line/model/engine-line-failures.ts';

/**
 * How much later than a moment a process must have started to be another than the one that had its id then: far more
 * than the second the process list rounds a start to and any step of the clock between a process's start and its first
 * note of the time, and far less than the system takes to give an id out again.
 */
const START_TOLERANCE = Duration.minutes(1);

/**
 * When the process with the id started, as the system's process list prints it (`Tue Dec 22 01:00:01 2026`).
 */
const startOf = Effect.fnUntraced(function* (process: number) {
  const printed = yield* processList(['-o', 'lstart=', '-p', `${process}`]);
  const start = DateTime.make(`${String.trim(printed)} UTC`);

  if (Option.isNone(start)) {
    return yield* ProcessListUnanswered.make({
      message: `it printed no start of process ${process}: ${String.trim(printed)}`,
    });
  }

  return DateTime.toUtc(start.value);
});

/**
 * Whether a process has the id: any answer to the probe but that there is none, so
 * that a process of another user, which may not be signalled, counts. The callers
 * ask only for an id a process can have, so one that is refused is a defect.
 */
const isThere = (process: number) => {
  return signalProcess({
    group: false,
    id: process,
    signal: 'probe',
  }).pipe(
    Effect.orDie,
    Effect.map((outcome) => {
      return outcome !== 'gone';
    }),
  );
};

/**
 * Whether the process that had an id at a moment lives still: a process has the id, and it did not start
 * after the moment, as one does that the system gave the id of a process that ended. A process, unlike a
 * time it last wrote, cannot look gone while the host sleeps. Fails with `ProcessListUnanswered` where a
 * process has the id and the system does not say when it started; a caller that must not take a live
 * process for gone counts it as the same. The list also fails for a process that ended since it was
 * found, so a failed answer counts only where the process is there still.
 */
export const livesSince = Effect.fn('livesSince')(function* (process: number, moment: DateTime.Utc) {
  if (!(yield* isThere(process))) {
    return false;
  }

  const start = yield* Effect.result(startOf(process));

  if (Result.isFailure(start) && !(yield* isThere(process))) {
    return false;
  }

  const startedAt = yield* Effect.fromResult(start);

  return !DateTime.isGreaterThan(startedAt, DateTime.addDuration(moment, START_TOLERANCE));
});
