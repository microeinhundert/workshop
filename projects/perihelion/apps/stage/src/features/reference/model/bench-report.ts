import { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Schema } from 'effect';

import { FrameTimeStatistics } from '#src/features/reference/model/frame-time-statistics.ts';
import { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The frame times of one view: what they sum up to and each interval, in milliseconds.
 */
const ViewBench = Schema.Struct({
  intervalsMs: Schema.Array(Schema.Finite),
  statistics: FrameTimeStatistics,
  view: StageView,
});

/**
 * `Saved/Reference/bench-<width>x<height>.json`: the uncapped frame times of the reference page at one resolution, the
 * score running from its start, measured per view as the interval between animation frames, with the browser and the
 * renderer they were measured on.
 */
export const BenchReport = Schema.Struct({
  browser: Schema.String,
  renderer: Schema.String,
  resolution: Resolution,
  seconds: Schema.Int,
  views: Schema.Array(ViewBench),
});

/**
 * A report of the reference page's frame times.
 */
export type BenchReport = typeof BenchReport.Type;
