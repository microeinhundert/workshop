import { PROCESS_GRACE, runBoundedProcess, signalProcess } from '@microeinhundert/effect-kit';
import { DateTime, Duration, Effect, Option, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long the system's process list is waited for before a process's start counts as unknown.
 */
const LIST_DEADLINE = Duration.seconds(10);

/**
 * How much later than a moment a process must have started to be another than the one that had its id then: far more
 * than the second the process list rounds a start to and any step of the clock between a process's start and its first
 * note of the time, and far less than the system takes to give an id out again.
 */
const START_TOLERANCE = Duration.minutes(1);

/**
 * When the process with the id started, as the system's process list prints it (`Tue Dec 22 01:00:01 2026`, in UTC and
 * English whatever the host's settings); none where the list cannot say.
 */
const startOf = (process: number) => {
  return runBoundedProcess(
    ChildProcess.make('ps', ['-o', 'lstart=', '-p', `${process}`], {
      env: {
        LC_ALL: 'C',
        TZ: 'UTC',
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    LIST_DEADLINE,
  ).pipe(
    Effect.map(({ exitCode, stdout }) => {
      if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
        return Option.none<DateTime.Utc>();
      }

      return Option.map(DateTime.make(`${String.trim(stdout)} UTC`), DateTime.toUtc);
    }),
    Effect.orElseSucceed(Option.none<DateTime.Utc>),
  );
};

/**
 * Whether a process has the id: any answer to the probe but that there is none, so that a process of another user,
 * which may not be signalled, counts.
 */
const isThere = (process: number) => {
  return Effect.map(
    signalProcess({
      group: false,
      id: process,
      signal: 'probe',
    }),
    (outcome) => {
      return outcome !== 'gone';
    },
  );
};

/**
 * Whether the process that had an id at a moment lives still: a process has the id, and it did not start after the
 * moment, as one does that the system gave the id of a process that ended. A process whose start the system cannot say
 * counts as the same. A process, unlike a time it last wrote, cannot look gone while the host sleeps.
 */
export const livesSince = Effect.fn('livesSince')(function* (process: number, moment: DateTime.Utc) {
  if (!(yield* isThere(process))) {
    return false;
  }

  const start = yield* startOf(process);

  return !Option.exists(start, DateTime.isGreaterThan(DateTime.addDuration(moment, START_TOLERANCE)));
});
