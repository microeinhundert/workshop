import { Array, Number, Option } from 'effect';

/**
 * How many values a pixel has in the data of a picture: three colours and how opaque it is.
 */
const VALUES_OF_PIXEL = 4;

/**
 * How many pixels may be off by one step in several channels. The browser rounds the grey
 * edge of a rounded corner up in one run and down in the next, which moved 36 pixels of a
 * long page at most. A token that moves by one step changes a whole line or ground.
 */
const MOST_ROUNDED = 64;

/**
 * A pixel that differs, in the picture of the differences.
 */
const DIFFERENT = [255, 0, 0, 255];

/**
 * The values of a picture's pixels.
 */
type PixelValues = Uint8Array | Uint8ClampedArray;

/**
 * What sets a picture apart from the one kept.
 */
interface PictureDifference {
  readonly message: string;
  /**
   * The picture of the differences: each pixel that differs in red, on nothing.
   */
  readonly painted: Uint8Array;
}

/**
 * How far each channel of the two pixels at a place is apart.
 */
const stepsAt = (reference: PixelValues, actual: PixelValues, pixel: number) => {
  return Array.makeBy(VALUES_OF_PIXEL, (channel) => {
    const index = pixel * VALUES_OF_PIXEL + channel;

    return Math.abs((reference[index] ?? 0) - (actual[index] ?? 0));
  });
};

/**
 * The places of the pixels that differ at all. Nearly every pixel is the same, so only these are looked into.
 */
const differingPixels = (reference: PixelValues, actual: PixelValues) => {
  const before = new Uint32Array(new Uint8Array(reference).buffer);
  const after = new Uint32Array(new Uint8Array(actual).buffer);

  const pixels = Array.makeBy(before.length, (pixel) => {
    return pixel;
  });

  return Array.filter(pixels, (pixel) => {
    return before[pixel] !== after[pixel];
  });
};

/**
 * Pixels in red, in a picture with this many values.
 */
const paintedAt = (pixels: readonly number[], length: number) => {
  const painted = new Uint8Array(length);

  Array.forEach(pixels, (pixel) => {
    painted.set(DIFFERENT, pixel * VALUES_OF_PIXEL);
  });

  return painted;
};

/**
 * What sets a picture apart from the one kept of the same size; none where only the browser's rounding
 * does. One step of 255 in one channel always passes, which nobody sees. A pixel off by more never does.
 */
export const pictureDifference = (reference: PixelValues, actual: PixelValues): Option.Option<PictureDifference> => {
  const pixels = differingPixels(reference, actual);

  const steps = Array.map(pixels, (pixel) => {
    return stepsAt(reference, actual, pixel);
  });

  const far = Array.countBy(steps, Array.some(Number.isGreaterThan(1)));

  const rounded = Array.countBy(steps, (apart) => {
    return Array.every(apart, Number.isLessThanOrEqualTo(1)) && Number.sumAll(apart) > 1;
  });

  if (far === 0 && rounded <= MOST_ROUNDED) {
    return Option.none();
  }

  return Option.some({
    message: `${far} pixels differ by more than one step of 255, and ${rounded} by one step in several channels, of which ${MOST_ROUNDED} may.`,
    painted: paintedAt(pixels, reference.length),
  });
};
