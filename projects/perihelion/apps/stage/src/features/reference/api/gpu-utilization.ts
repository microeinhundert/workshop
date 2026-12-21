import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, pipe, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GpuUtilizationUnreadable } from '#src/features/reference/model/reference-failures.ts';

/**
 * The line of the performance statistics `ioreg` prints for an Apple GPU's accelerator, one dictionary among whose keys
 * stands the device utilization in percent (`"PerformanceStatistics" = {…,"Device Utilization %"=<percent>,…}`): the
 * share of time any of its units (tiler, renderer, compute) was busy.
 */
const StatisticsLine = Schema.String.pipe(Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, '"Device Utilization %"=', Schema.Int, Schema.String]), SchemaTransformation.passthroughSupertype()));

/**
 * Reads a line as the line of the performance statistics, none where it is not that line.
 */
const decodeStatisticsLine = Schema.decodeOption(StatisticsLine);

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
    Array.findFirst(String.split(printed, '\n'), (line) => {
      return decodeStatisticsLine(line);
    }),
    Option.map((parts) => {
      return Tuple.get(parts, 2);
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
