import { printing, type ProcessAnswer } from '@microeinhundert/test-kit';
import { Array, MutableRef, Option, pipe } from 'effect';

/**
 * What `ioreg -r -d 1 -c IOAccelerator` prints for an Apple GPU at the given device utilization, the statistics' other
 * fields around it as the M2 Max prints them: its tiler and renderer less busy than the device, which counts the time
 * any unit was, so a reader of another key than the device's reads another number.
 */
export const ioregPrinting = (percent: number) => {
  const tiler = Math.floor(percent / 4);
  const renderer = Math.floor(percent / 2);

  return printing(`+-o AGXAcceleratorG14X  <class AGXAcceleratorG14X>\n    "PerformanceStatistics" = {"Tiler Utilization %"=${tiler},"Renderer Utilization %"=${renderer},"Device Utilization %"=${percent},"In use system memory"=26345472}\n`);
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
