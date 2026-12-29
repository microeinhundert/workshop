import { Array, Number } from 'effect';

/**
 * How much of a pixel's luminance its red, its green and its blue make, as WCAG defines it.
 */
const CHANNEL_WEIGHTS: readonly number[] = [0.2126, 0.7152, 0.0722];

/**
 * How many values a pixel has in the data of a picture: three colours and how opaque it is.
 */
const VALUES_OF_PIXEL = 4;

/**
 * The least contrast by which a change can be told, that of WCAG's Non-text Contrast.
 */
const LEAST_CONTRAST = 3;

/**
 * The light a value of 0 to 255 stands for, as a share of the most it gives.
 */
const lightOf = (value: number): number => {
  const share = value / 255;

  if (share <= 0.04045) {
    return share / 12.92;
  }

  return ((share + 0.055) / 1.055) ** 2.4;
};

/**
 * The relative luminance of the pixel whose values start at an index.
 */
const luminanceAt = (picture: Uint8ClampedArray, start: number): number => {
  return Number.sumAll(
    Array.map(CHANNEL_WEIGHTS, (weight, channel) => {
      return weight * lightOf(picture[start + channel] ?? 0);
    }),
  );
};

/**
 * How many pixels differ between two pictures of the same size by
 * a contrast of at least 3 : 1, from the values of their pixels.
 */
export const changedPixels = (before: Uint8ClampedArray, after: Uint8ClampedArray): number => {
  const pixels = Array.range(0, before.length / VALUES_OF_PIXEL - 1);

  return Array.length(
    Array.filter(pixels, (pixel) => {
      const start = pixel * VALUES_OF_PIXEL;
      const first = luminanceAt(before, start);
      const second = luminanceAt(after, start);

      return (Number.max(first, second) + 0.05) / (Number.min(first, second) + 0.05) >= LEAST_CONTRAST;
    }),
  );
};
