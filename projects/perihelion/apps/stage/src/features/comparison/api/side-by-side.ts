import { Effect, type Function, Number, Predicate } from 'effect';
import sharp, { type OverlayOptions } from 'sharp';

import { SideBySideFailed } from '#src/features/comparison/model/comparison-failures.ts';

/**
 * How wide the divider between the two frames is, in pixels.
 */
const DIVIDER_WIDTH = 4;

/**
 * The colour of the divider and of the margins of an Unreal capture of another aspect: a dark grey, apart from the
 * black of both frames' hall.
 */
const DIVIDER_COLOUR = '#333333';

/**
 * How many label heights fit the frame's height: a label of a 1080p frame is 40 px high.
 */
const LABELS_PER_HEIGHT = 27;

/**
 * The two frames of one shot and where their comparison goes.
 */
interface SideBySide {
  readonly output: string;
  readonly reference: string;
  readonly shot: string;
  readonly unreal: string;
}

/**
 * The size of a frame in pixels.
 */
interface FrameSize {
  readonly height: number;
  readonly width: number;
}

/**
 * What a rejection says: an error's message, or the value as text.
 */
const reasonOf = (cause: unknown) => {
  if (Predicate.isError(cause)) {
    return cause.message;
  }

  return globalThis.String(cause);
};

/**
 * Runs one of sharp's steps for a shot; fails with `SideBySideFailed`, naming the shot and sharp's reason, where it
 * rejects.
 */
const step = <Value>(shot: string, run: Function.LazyArg<Promise<Value>>) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return SideBySideFailed.make({
        message: `The frames of ${shot} could not be set side by side: ${reasonOf(cause)}`,
      });
    },
    try: run,
  });
};

/**
 * The size of the reference frame, which the comparison takes for both halves.
 */
const frameSize = Effect.fnUntraced(function* (shot: string, file: string) {
  const { height, width } = yield* step(shot, () => {
    return sharp(file).metadata();
  });

  const size: FrameSize = {
    height,
    width,
  };

  return size;
});

/**
 * The labels of the two halves, as an SVG of the comparison's size: "three.js" over the reference frame and "Unreal"
 * over the capture, white on a dark band in their top left corners.
 */
const labelsSvg = ({ height, width }: FrameSize) => {
  const size = Number.max(10, Math.round(height / LABELS_PER_HEIGHT));
  const band = Math.round(size * 1.6);
  const right = width + DIVIDER_WIDTH;

  return new TextEncoder().encode(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2 + DIVIDER_WIDTH}" height="${height}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="#ffffff"><rect width="${size * 6}" height="${band}" fill="#000000" fill-opacity="0.6"/><text x="${size / 2}" y="${size * 1.15}">three.js</text><rect x="${right}" width="${size * 5}" height="${band}" fill="#000000" fill-opacity="0.6"/><text x="${right + size / 2}" y="${size * 1.15}">Unreal</text></svg>`,
  );
};

/**
 * The labels of a comparison of frames of the given size, rendered to a PNG for sharp to lay over it.
 */
const labelsOf = (shot: string, size: FrameSize) => {
  return step(shot, () => {
    return sharp(labelsSvg(size)).png().toBuffer();
  });
};

/**
 * The Unreal capture scaled to the reference frame's size, kept in its aspect with dark margins where it differs.
 */
const scaledCapture = (shot: string, unreal: string, size: FrameSize) => {
  return step(shot, () => {
    return sharp(unreal)
      .resize(size.width, size.height, {
        background: DIVIDER_COLOUR,
        fit: 'contain',
      })
      .png()
      .toBuffer();
  });
};

/**
 * What a comparison is laid out from: the reference frame's file and width, the scaled capture and the labels.
 */
interface Layers {
  readonly labels: OverlayOptions['input'];
  readonly reference: string;
  readonly scaled: OverlayOptions['input'];
  readonly width: number;
}

/**
 * The layers of a comparison: the reference frame at the left, the scaled capture right of the divider, the labels over
 * both.
 */
const layersOf = ({ labels, reference, scaled, width }: Layers): readonly OverlayOptions[] => {
  return [
    {
      input: reference,
      left: 0,
      top: 0,
    },
    {
      input: scaled,
      left: width + DIVIDER_WIDTH,
      top: 0,
    },
    {
      input: labels,
      left: 0,
      top: 0,
    },
  ];
};

/**
 * Writes the reference frame and the Unreal capture of one shot side by side into one PNG, the reference on the left,
 * the capture scaled to the reference frame's size on the right, apart by a divider and each labelled. Fails with
 * `SideBySideFailed`, naming the shot, where a frame cannot be read or the comparison cannot be written.
 */
export const writeSideBySide = Effect.fn('writeSideBySide')(function* ({ output, reference, shot, unreal }: SideBySide) {
  const size = yield* frameSize(shot, reference);
  const scaled = yield* scaledCapture(shot, unreal, size);
  const labels = yield* labelsOf(shot, size);

  yield* step(shot, () => {
    return sharp({
      create: {
        background: DIVIDER_COLOUR,
        channels: 3,
        height: size.height,
        width: size.width * 2 + DIVIDER_WIDTH,
      },
    })
      .composite([
        ...layersOf({
          labels,
          reference,
          scaled,
          width: size.width,
        }),
      ])
      .png()
      .toFile(output);
  });
});
