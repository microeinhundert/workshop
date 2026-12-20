import { Array, Number, Option, Order } from 'effect';

import type { FrameTimeStatistics } from '#src/features/reference/model/frame-time-statistics.ts';

/**
 * The time each frame took, in the unit of the timestamps: the interval from each frame's timestamp to the next one's,
 * as a frame loop driven by `requestAnimationFrame` measures it; none for fewer than two timestamps.
 */
export const frameIntervals = (timestamps: readonly number[]) => {
  return Array.zipWith(Array.drop(timestamps, 1), timestamps, Number.subtract);
};

/**
 * The frame time below which the given percent of the sorted frame times lie, by nearest rank: the time of the frame
 * at rank ⌈percent · count / 100⌉, so the 99th percentile of 100 frames is the 99th fastest; none for no frames.
 */
const percentile = (sorted: readonly number[], percent: number) => {
  return Array.get(sorted, Math.ceil((percent * sorted.length) / 100) - 1);
};

/**
 * What a run of frame times sums up to (count, average, the 50th, 95th and 99th percentile and the longest), in their
 * own unit and order-free; none for no frames. Pure, so the frame times of the reference page and those the engine
 * records sum up alike.
 */
export const frameTimeStatistics = (intervals: readonly number[]): Option.Option<FrameTimeStatistics> => {
  const sorted = Array.sort(intervals, Order.Number);

  return Option.all({
    averageMs: Number.divide(Number.sumAll(sorted), sorted.length),
    frames: Option.some(sorted.length),
    maxMs: Array.last(sorted),
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
  });
};
