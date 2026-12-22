import { Array, Number, Order, Schema } from 'effect';

import { CHANNELS, partStart, type RawImage } from '#src/features/comparison/model/image-difference.ts';

/**
 * A value measured over a whole frame and over each region of its grid, row by row from the top left.
 */
interface PartValues {
  readonly regions: readonly number[];
  readonly whole: number;
}

/**
 * The step from one frame of a sequence to the next: the file of the frame it leads to, that frame's brightness, and
 * the mean difference of every channel between the two, as `compare images` gives it for a pair, all in 255ths.
 */
export interface FrameStep {
  readonly brightness: PartValues;
  readonly change: PartValues;
  readonly file: string;
}

/**
 * What a sequence is measured from beside its steps: the size of its frames, the grid of its regions and the brightness
 * of its first frame.
 */
interface SequenceStart {
  readonly brightness: PartValues;
  readonly grid: number;
  readonly height: number;
  readonly width: number;
}

/**
 * How a part of the frames changes over a sequence, in 255ths. `mean` and `largest` are the difference of every channel
 * of every pixel from one frame to the next, on average and in the step that changes most, which leads to the frame
 * `largestAt`; they grow with noise that leaves the part as bright as it was. `brightness` is the mean of every channel
 * of the part, which noise hardly moves and a flash does.
 */
const CHANGE_FIELDS = {
  brightness: Schema.Struct({
    highest: Schema.Finite,
    largestStep: Schema.Finite,
    lowest: Schema.Finite,
    mean: Schema.Finite,
  }),
  largest: Schema.Finite,
  largestAt: Schema.String,
  mean: Schema.Finite,
};

/**
 * How a sequence of frames changes from each to the next, as a whole and in each region of the grid, counted from 1 at
 * the top left: what `compare sequence` prints.
 */
export const SequenceChange = Schema.Struct({
  ...CHANGE_FIELDS,
  frames: Schema.Int,
  grid: Schema.Int,
  height: Schema.Int,
  regions: Schema.Array(
    Schema.Struct({
      ...CHANGE_FIELDS,
      column: Schema.Int,
      row: Schema.Int,
    }),
  ),
  width: Schema.Int,
});

/**
 * How a sequence of frames changes from each to the next.
 */
export type SequenceChange = typeof SequenceChange.Type;

/**
 * A part of a frame by its first column and row and by those after its last.
 */
interface Bounds {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/**
 * The sum of every channel of the pixels within the bounds.
 */
const channelSum = ({ pixels, width }: RawImage, { bottom, left, right, top }: Bounds) => {
  return Number.sumAll(
    Array.makeBy(bottom - top, (row) => {
      const start = (top + row) * width;

      return pixels.subarray((start + left) * CHANNELS, (start + right) * CHANNELS).reduce(Number.sum, 0);
    }),
  );
};

/**
 * The mean of every channel of the pixels within the bounds, 0 where they hold none.
 */
const brightnessWithin = (image: RawImage, bounds: Bounds) => {
  const channels = (bounds.bottom - bounds.top) * (bounds.right - bounds.left) * CHANNELS;

  if (channels === 0) {
    return 0;
  }

  return channelSum(image, bounds) / channels;
};

/**
 * How bright a frame is, as the mean of every channel in 255ths, as a whole and in each region of a grid.
 */
export const frameBrightness = (image: RawImage, grid: number): PartValues => {
  const regions = Array.flatMap(Array.range(0, grid - 1), (row) => {
    return Array.map(Array.range(0, grid - 1), (column) => {
      return brightnessWithin(image, {
        bottom: partStart(image.height, grid, row + 1),
        left: partStart(image.width, grid, column),
        right: partStart(image.width, grid, column + 1),
        top: partStart(image.height, grid, row),
      });
    });
  });

  return {
    regions,
    whole: brightnessWithin(image, {
      bottom: image.height,
      left: 0,
      right: image.width,
      top: 0,
    }),
  };
};

/**
 * A part of a frame's step: its change and the file the step leads to.
 */
interface PartStep {
  readonly change: number;
  readonly file: string;
}

/**
 * Orders the steps of a part by how much they change it.
 */
const byChange = Order.mapInput(Order.Number, ({ change }: PartStep) => {
  return change;
});

/**
 * The mean of a list of numbers.
 */
const meanOf = (values: readonly [number, ...number[]]) => {
  return Number.sumAll(values) / Array.length(values);
};

/**
 * How bright a part is over the frames, and by how much it moves at most from one to the next.
 */
const brightnessOver = (levels: readonly [number, ...number[]]) => {
  const moves = Array.zipWith(levels, Array.drop(levels, 1), (from, to) => {
    return Math.abs(to - from);
  });

  return {
    highest: Array.max(levels, Order.Number),
    largestStep: Array.max(Array.prepend(moves, 0), Order.Number),
    lowest: Array.min(levels, Order.Number),
    mean: meanOf(levels),
  };
};

/**
 * How one part of the frames changes over the steps, from the part's value of each.
 */
const changeOf = (start: SequenceStart, steps: readonly [FrameStep, ...FrameStep[]], valueOf: (values: PartValues) => number) => {
  const changes = Array.map(steps, ({ change, file }): PartStep => {
    return {
      change: valueOf(change),
      file,
    };
  });

  const largest = Array.max(changes, byChange);

  const levels = Array.map(steps, ({ brightness }) => {
    return valueOf(brightness);
  });

  return {
    brightness: brightnessOver(Array.prepend(levels, valueOf(start.brightness))),
    largest: largest.change,
    largestAt: largest.file,
    mean: meanOf(
      Array.map(changes, ({ change }) => {
        return change;
      }),
    ),
  };
};

/**
 * How a sequence changes from each frame to the next, from its first frame and its steps in their order: the mean and
 * the largest of the steps' changes, with the frame the largest leads to, and what the brightness lies between and
 * moves by at most from one frame to the next, as a whole and in each region of the grid.
 */
export const sequenceChange = (start: SequenceStart, steps: readonly [FrameStep, ...FrameStep[]]): SequenceChange => {
  const regions = Array.map(start.brightness.regions, (_, index) => {
    return {
      ...changeOf(start, steps, (values) => {
        return values.regions[index] ?? 0;
      }),
      column: (index % start.grid) + 1,
      row: Math.floor(index / start.grid) + 1,
    };
  });

  return {
    ...changeOf(start, steps, ({ whole }) => {
      return whole;
    }),
    frames: Array.length(steps) + 1,
    grid: start.grid,
    height: start.height,
    regions,
    width: start.width,
  };
};
