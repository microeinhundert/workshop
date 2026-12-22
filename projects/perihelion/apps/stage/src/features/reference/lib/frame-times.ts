import { Array, Number, Option, Order } from 'effect';

import type { FrameTimeStatistics } from '#src/features/reference/model/frame-time-statistics.ts';
import { median, percentile } from '#src/shared/model/percentile.ts';

/**
 * The time each frame took, in the unit of the timestamps: the interval from each frame's timestamp to the next one's,
 * as a frame loop driven by `requestAnimationFrame` measures it; none for fewer than two timestamps.
 */
export const frameIntervals = (timestamps: readonly number[]) => {
  return Array.zipWith(Array.drop(timestamps, 1), timestamps, Number.subtract);
};

/**
 * What a run of frame times sums up to (count, average, the median, the 95th and 99th percentile and the longest), in
 * their own unit and order-free; none for no frames. Pure, so the frame times of the reference page and those the
 * engine records sum up alike.
 */
export const frameTimeStatistics = (intervals: readonly number[]): Option.Option<FrameTimeStatistics> => {
  const sorted = Array.sort(intervals, Order.Number);

  return Option.all({
    averageMs: Number.divide(Number.sumAll(sorted), sorted.length),
    frames: Option.some(sorted.length),
    maxMs: Array.last(sorted),
    p50Ms: Option.some(median(sorted)),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
  });
};
