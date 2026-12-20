import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Effect, Number, Option, pipe, Result, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GpuUtilizationUnreadable } from '#src/features/reference/model/reference-failures.ts';

/**
 * The device utilization of an Apple GPU in the performance statistics `ioreg` prints for its accelerator, in percent:
 * the share of time any of its units (tiler, renderer, compute) was busy.
 */
const DEVICE_UTILIZATION = /"Device Utilization %"=(\d+)/u;

/**
 * What a failure to read the utilization adds to its reason.
 */
const UNREADABLE_CONSEQUENCE = 'so the benchmark cannot tell whether the GPU is idle.';

/**
 * The device utilization of the first accelerator in what `ioreg` printed, in percent. Fails with
 * `GpuUtilizationUnreadable` where it printed none, as for a Mac without an Apple GPU.
 */
const requireDeviceUtilization = (printed: string): Result.Result<number, GpuUtilizationUnreadable> => {
  return pipe(
    String.match(printed, DEVICE_UTILIZATION),
    Option.flatMap((match) => {
      return Number.parse(match[1] ?? String.empty);
    }),
    Result.fromOption(() => {
      return GpuUtilizationUnreadable.make({
        message: `ioreg printed no "Device Utilization %" of an Apple GPU, ${UNREADABLE_CONSEQUENCE}`,
      });
    }),
  );
};

/**
 * How busy the GPU is now, in percent, as the IOAccelerator's performance statistics count it (no root needed): one run
 * of `ioreg -r -d 1 -c IOAccelerator`. Fails with `GpuUtilizationUnreadable` where `ioreg` does not run or prints no
 * utilization.
 */
export const gpuUtilization = Effect.gen(function* () {
  const run = yield* runProcess(
    ChildProcess.make('ioreg', ['-r', '-d', '1', '-c', 'IOAccelerator'], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.mapError((cause) => {
      return GpuUtilizationUnreadable.make({
        message: `ioreg did not run (${cause.message}), ${UNREADABLE_CONSEQUENCE}`,
      });
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* GpuUtilizationUnreadable.make({
      message: `ioreg ended with exit code ${run.exitCode} (${String.trim(run.stderr)}), ${UNREADABLE_CONSEQUENCE}`,
    });
  }

  return yield* Effect.fromResult(requireDeviceUtilization(run.stdout));
});
