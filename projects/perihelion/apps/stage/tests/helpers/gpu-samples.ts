import { printing, type ProcessAnswer } from '@microeinhundert/test-kit';
import { Array, MutableRef, Option, pipe } from 'effect';

/**
 * What `ioreg -r -d 1 -c IOAccelerator` prints for an Apple GPU at the given device utilization, the statistics' other
 * fields around it as the M2 Max prints them.
 */
export const ioregPrinting = (percent: number) => {
  return printing(`+-o AGXAcceleratorG14X  <class AGXAcceleratorG14X>\n    "PerformanceStatistics" = {"Tiler Utilization %"=${percent},"Renderer Utilization %"=${percent},"Device Utilization %"=${percent},"In use system memory"=26345472}\n`);
};

/**
 * Answers each run of a process with the next of the given GPU utilizations, in percent, and the last one once they
 * run out; every run is taken for one of `ioreg`.
 */
export const gpuSamples = (percents: readonly [number, ...number[]]) => {
  const next = MutableRef.make(0);

  return (_line: string): ProcessAnswer => {
    const index = MutableRef.getAndIncrement(next);

    return pipe(
      Array.get(percents, index),
      Option.getOrElse(() => {
        return Array.lastNonEmpty(percents);
      }),
      ioregPrinting,
    );
  };
};
