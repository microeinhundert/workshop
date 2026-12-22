import { Schema } from 'effect';

/**
 * What a run of frames sums up to, in milliseconds per frame: how many frames, their average, their median (`p50Ms`),
 * the 95th and 99th percentile (nearest rank) and the longest. The same for both engines: the browser's frame intervals
 * and the engine's frame times.
 */
export const FrameTimeStatistics = Schema.Struct({
  averageMs: Schema.Finite,
  frames: Schema.Int,
  maxMs: Schema.Finite,
  p50Ms: Schema.Finite,
  p95Ms: Schema.Finite,
  p99Ms: Schema.Finite,
});

/**
 * What a run of frames sums up to.
 */
export type FrameTimeStatistics = typeof FrameTimeStatistics.Type;
