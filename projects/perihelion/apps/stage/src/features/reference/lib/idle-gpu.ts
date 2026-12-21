import { Duration, Effect, Number, Ref, Schedule } from 'effect';

import { gpuUtilization } from '#src/features/reference/api/gpu-utilization.ts';
import { GpuBusy } from '#src/features/reference/model/reference-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The utilization, in percent, at or below which the GPU counts as idle: what macOS's own compositor keeps it at.
 */
const IDLE_PERCENT = 5;

/**
 * How many idle samples in a row make the GPU idle, so a short pause of another program's work does not.
 */
const IDLE_SAMPLES = 4;

/**
 * How long apart the samples are taken.
 */
const SAMPLE_SPACING = Duration.millis(500);

/**
 * How long the wait lasts before it gives up on a GPU another program keeps busy.
 */
const WAIT_LIMIT = Duration.minutes(5);

/**
 * The count of idle samples in a row after one more sample of the given utilization: one more where it is idle, none
 * again where it is busy.
 */
const nextIdleRun = (idleRun: number, percent: number) => {
  if (percent > IDLE_PERCENT) {
    return 0;
  }

  return Number.increment(idleRun);
};

/**
 * Waits until no other program uses the GPU: its utilization at most 5 % in four samples in a row, 500 ms apart.
 * Fails with `GpuBusy` where that takes longer than 5 minutes, and with `GpuUtilizationUnreadable` where the
 * utilization cannot be read.
 */
export const awaitIdleGpu = Effect.gen(function* () {
  const idleRun = yield* Ref.make(0);

  const sample = Effect.flatMap(gpuUtilization, (percent) => {
    return Ref.updateAndGet(idleRun, (run) => {
      return nextIdleRun(run, percent);
    });
  });

  yield* Effect.repeat(sample, {
    schedule: Schedule.spaced(SAMPLE_SPACING),
    until: (run: number) => {
      return run >= IDLE_SAMPLES;
    },
  });
}).pipe(
  Effect.timeoutOrElse({
    duration: WAIT_LIMIT,
    orElse: () => {
      return Effect.fail(
        GpuBusy.make({
          message: `Another program kept the GPU busy (above ${IDLE_PERCENT} % for ${counted(Duration.toMinutes(WAIT_LIMIT), 'minute')}): close it and run the benchmark again.`,
        }),
      );
    },
  }),
  Effect.asVoid,
);
