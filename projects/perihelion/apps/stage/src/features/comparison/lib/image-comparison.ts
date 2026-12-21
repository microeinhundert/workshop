import { Array, Console, Effect, Number, Schema } from 'effect';

import { readRawImage } from '#src/features/comparison/api/raw-image.ts';
import { type DifferenceMeasure, ImageDifference, imageDifference, requireImagePair } from '#src/features/comparison/model/image-difference.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(ImageDifference, {
    space: 2,
  }),
);

/**
 * The places a mean is printed to: enough for the 0.006/255 two settled captures of one moment differ by.
 */
const MEAN_PLACES = 4;

/**
 * The places a share is printed to: one pixel in a million.
 */
const SHARE_PLACES = 6;

/**
 * What a part of a comparison measures: the mean difference and the share over the threshold.
 */
interface Measured {
  readonly mean: number;
  readonly over: number;
}

/**
 * A difference rounded for print.
 */
const rounded = <Part extends Measured>(part: Part): Part => {
  return {
    ...part,
    mean: Number.round(part.mean, MEAN_PLACES),
    over: Number.round(part.over, SHARE_PLACES),
  };
};

/**
 * Two images to compare and how finely.
 */
interface ImageComparison extends DifferenceMeasure {
  readonly first: string;
  readonly second: string;
}

/**
 * Compares two images of one size (two captures, a capture and a reference frame) and prints how they differ as JSON:
 * the mean difference of every channel in 255ths and the share of pixels whose largest channel difference is above the
 * threshold, for the whole image and for each region of the grid. Needs nothing beyond the workspace's own
 * dependencies. Fails with `ImageUnreadable` where a file is no image, and with `ImagesUnlike` where the two are not of
 * one size.
 */
export const compareImages = Effect.fn('compareImages')(function* ({ first, grid, second, threshold }: ImageComparison) {
  const firstImage = yield* readRawImage(first);
  const secondImage = yield* readRawImage(second);

  const pair = yield* Effect.fromResult(
    requireImagePair(
      {
        file: first,
        image: firstImage,
      },
      {
        file: second,
        image: secondImage,
      },
    ),
  );

  const difference = imageDifference(pair, {
    grid,
    threshold,
  });

  const text = yield* encodeReport({
    ...rounded(difference),
    regions: Array.map(difference.regions, rounded),
  });

  yield* Console.log(text);
});
