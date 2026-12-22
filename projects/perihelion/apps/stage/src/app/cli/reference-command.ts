import { atLeast, ShowSeconds, StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { benchReference } from '#src/features/reference/lib/reference-bench.ts';
import { captureReference } from '#src/features/reference/lib/reference-capture.ts';
import { ACT_MOMENTS, referenceShots } from '#src/features/reference/model/reference-shot.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * `--view <view>`, repeatable: the views to shoot or measure, all eight where none is given.
 */
const viewsFlag = wordFlag('view', StageView.literals).pipe(Flag.atLeast(0), Flag.withDescription('A view, repeatable: floor, in-crowd, crane, booth, solo, stage, hall or front-row (default: all eight)'));

/**
 * The views a command line names, every view where it names none.
 */
const chosenViews = (views: readonly StageView[]) => {
  if (Array.isReadonlyArrayNonEmpty(views)) {
    return views;
  }

  return StageView.literals;
};

/**
 * The moments a command line names, the main look of every act where it names none.
 */
const chosenMoments = (moments: readonly number[]) => {
  if (Array.isReadonlyArrayNonEmpty(moments)) {
    return moments;
  }

  return ACT_MOMENTS;
};

/**
 * The flags of `reference capture`.
 */
interface CaptureFlags {
  readonly headed: boolean;
  readonly resolution: Resolution;
  readonly times: readonly number[];
  readonly views: readonly StageView[];
}

/**
 * The flags of `reference bench`.
 */
interface BenchFlags {
  readonly resolution: Resolution;
  readonly seconds: number;
  readonly views: readonly StageView[];
}

/**
 * `reference capture`: the Original's frames of the views at the moments asked.
 */
const referenceCaptureCommand = Command.make(
  'capture',
  {
    headed: Flag.Boolean('headed').pipe(Flag.withDefault(false), Flag.withDescription("Show the browser's window while it draws")),
    resolution: resolutionFlag,
    times: schemaFlag(Primitive.Finite, 'time', ShowSeconds).pipe(Flag.atLeast(0), Flag.withMetavar('SECONDS'), Flag.withDescription('A time of the score in seconds, repeatable (default: the main look of each of the six acts)')),
    views: viewsFlag,
  },
  ({ headed, resolution, times, views }: CaptureFlags) => {
    return captureReference({
      headed,
      resolution,
      shots: referenceShots(chosenViews(views), chosenMoments(times)),
    });
  },
).pipe(Command.withDescription("Capture the Original's frames in Google Chrome on the GPU into Saved/Reference/frames/<view>_<seconds>s.png, recorded in Saved/Reference/manifest.json"));

/**
 * `reference bench`: the Original's frame times per view.
 */
const referenceBenchCommand = Command.make(
  'bench',
  {
    resolution: resolutionFlag,
    seconds: schemaFlag(Primitive.Int, 'seconds', Schema.Int.check(atLeast(1))).pipe(Flag.withDefault(20), Flag.withDescription('How many seconds each view is measured, after 2 s of warm-up')),
    views: viewsFlag,
  },
  ({ resolution, seconds, views }: BenchFlags) => {
    return benchReference({
      resolution,
      seconds,
      views: chosenViews(views),
    });
  },
).pipe(Command.withDescription("Measure the Original's uncapped frame times per view in a Google Chrome window on the M2 Max, each once the GPU is idle, into Saved/Reference/bench-<width>x<height>.json"));

/**
 * `reference`: the frames and the frame times of the Original, the three.js page the stage is compared with.
 */
export const referenceCommand = Command.make('reference').pipe(
  Command.withDescription('Capture the frames and measure the frame times of the Original (reference/Perihelion.html) to compare the stage with'),
  Command.withSubcommands([referenceCaptureCommand, referenceBenchCommand]),
);
