import { causeProblem } from '@microeinhundert/kit-foundation';
import { Duration, Effect, Option } from 'effect';

/**
 * How long a sweep may take before it is left for the next one.
 */
const SWEEP_DEADLINE = Duration.seconds(2);

/**
 * Runs a sweep, which answers how many entries it removed, as housekeeping: under {@link SWEEP_DEADLINE}, and never
 * part of what it runs beside. How it ended is logged with the given log line (the caller's event, at the debug
 * level): what it removed (`outcome`), or why it removed nothing (`problem`) where it failed, died or ran out of time.
 * An interruption of the caller still interrupts.
 */
export const sweepWithinDeadline = Effect.fnUntraced(
  function* <Failure, Requirements>(logged: Effect.Effect<void>, sweep: Effect.Effect<number, Failure, Requirements>) {
    const removed = yield* Effect.timeoutOption(sweep, SWEEP_DEADLINE);

    const outcome = Option.match(removed, {
      onNone: () => {
        return {
          problem: `not finished within ${Duration.format(SWEEP_DEADLINE)}`,
        };
      },
      onSome: (count) => {
        return {
          outcome: `removed ${count}`,
        };
      },
    });

    yield* Effect.annotateLogs(logged, outcome);
  },
  (effect, logged) => {
    return effect.pipe(
      Effect.catch((error) => {
        return Effect.annotateLogs(logged, {
          problem: causeProblem(error),
        });
      }),
      Effect.catchDefect((defect) => {
        return Effect.annotateLogs(logged, {
          problem: causeProblem(defect),
        });
      }),
    );
  },
);
