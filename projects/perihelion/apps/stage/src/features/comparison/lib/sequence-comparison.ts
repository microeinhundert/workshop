import { Array, Console, Effect, FileSystem, Number, Order, Path, pipe, Ref, Schema, String } from 'effect';

import { readRawImage } from '#src/features/comparison/api/raw-image.ts';
import { SequenceTooShort } from '#src/features/comparison/model/comparison-failures.ts';
import { frameBrightness, type FrameStep, SequenceChange, sequenceChange } from '#src/features/comparison/model/frame-steps.ts';
import { imageDifference, type ReadImage, requireImagePair } from '#src/features/comparison/model/image-difference.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(SequenceChange, {
    space: 2,
  }),
);

/**
 * The places a change or a brightness is printed to, as `compare images` prints a mean.
 */
const PLACES = 4;

/**
 * What a part of a report measures: how it changes from frame to frame, and its brightness.
 */
type Measured = Pick<SequenceChange, 'brightness' | 'largest' | 'mean'>;

/**
 * A part of a report rounded for print.
 */
const rounded = <Part extends Measured>(part: Part): Part => {
  return {
    ...part,
    brightness: {
      highest: Number.round(part.brightness.highest, PLACES),
      largestStep: Number.round(part.brightness.largestStep, PLACES),
      lowest: Number.round(part.brightness.lowest, PLACES),
      mean: Number.round(part.brightness.mean, PLACES),
    },
    largest: Number.round(part.largest, PLACES),
    mean: Number.round(part.mean, PLACES),
  };
};

/**
 * The frames of a sequence's folder, its PNGs in the order of their names. Fails with `SequenceTooShort`, naming the
 * folder, where it holds fewer than two.
 */
const framesIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(folder);

  const frames = pipe(
    files,
    Array.filter(String.endsWith('.png')),
    Array.sort(Order.String),
    Array.map((file) => {
      return path.join(folder, file);
    }),
  );

  const rest = Array.drop(frames, 1);

  if (!Array.isReadonlyArrayNonEmpty(frames) || !Array.isReadonlyArrayNonEmpty(rest)) {
    return yield* SequenceTooShort.make({
      message: `${folder} holds ${counted(frames.length, 'frame')} (.png), and a change from frame to frame takes two: write a sequence with \`npm run unreal:capture -- --sequence <frames>\`.`,
    });
  }

  return {
    first: Array.headNonEmpty(frames),
    rest,
  };
});

/**
 * A frame's file and its pixels.
 */
const readFrame = Effect.fnUntraced(function* (file: string) {
  const read: ReadImage = {
    file,
    image: yield* readRawImage(file),
  };

  return read;
});

/**
 * The step from one frame to the next, measured in a grid of regions. Fails with `ImagesUnlike` where the two are not
 * of one size.
 */
const stepBetween = Effect.fnUntraced(function* (before: ReadImage, after: ReadImage, grid: number) {
  const path = yield* Path.Path;
  const pair = yield* Effect.fromResult(requireImagePair(before, after));

  const difference = imageDifference(pair, {
    grid,
    threshold: 0,
  });

  const step: FrameStep = {
    brightness: frameBrightness(after.image, grid),
    change: {
      regions: Array.map(difference.regions, ({ mean }) => {
        return mean;
      }),
      whole: difference.mean,
    },
    file: path.basename(after.file),
  };

  return step;
});

/**
 * The steps of a sequence from its first frame through the files of the rest, each frame read once and only two held at
 * a time.
 */
const stepsThrough = Effect.fnUntraced(function* (first: ReadImage, rest: readonly [string, ...string[]], grid: number) {
  const latest = yield* Ref.make(first);

  return yield* Effect.forEach(
    rest,
    Effect.fnUntraced(function* (file) {
      const after = yield* readFrame(file);
      const before = yield* Ref.getAndSet(latest, after);

      return yield* stepBetween(before, after, grid);
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * A sequence to measure and how finely.
 */
interface SequenceComparison {
  readonly folder: string;
  readonly grid: number;
}

/**
 * Measures how the frames of a folder change from each to the next, in the order of their names, and prints it as JSON
 * for the whole frame and for each region of the grid: the mean and the largest difference of every channel in 255ths,
 * as `compare images` gives it for a pair, and what the brightness lies between and moves by at most at once. Fails
 * with `SequenceTooShort` where the folder holds fewer than two frames, with `ImageUnreadable` where one is no image,
 * and with `ImagesUnlike` where they are not of one size.
 */
export const compareSequence = Effect.fn('compareSequence')(function* ({ folder, grid }: SequenceComparison) {
  const frames = yield* framesIn(folder);
  const first = yield* readFrame(frames.first);
  const steps = yield* stepsThrough(first, frames.rest, grid);

  const change = sequenceChange(
    {
      brightness: frameBrightness(first.image, grid),
      grid,
      height: first.image.height,
      width: first.image.width,
    },
    steps,
  );

  const text = yield* encodeReport({
    ...rounded(change),
    regions: Array.map(change.regions, rounded),
  });

  yield* Console.log(text);
});
