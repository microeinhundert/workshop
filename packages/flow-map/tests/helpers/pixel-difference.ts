import { Array, Effect, Number } from 'effect';
import sharp from 'sharp';

/**
 * A part of an image.
 */
interface Cut {
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

/**
 * How far a colour may be from another before an eye sees it.
 */
const VISIBLE = 12;

/**
 * Two programs draw the edge of a letter with other shades. Blurred by this many pixels, both look alike.
 */
const LETTER_EDGE = 1.5;

/**
 * The colours of a part of an image, one number for each of red, green and blue.
 */
const colorsIn = (image: string | Uint8Array, cut: Cut) => {
  return Effect.promise(() => {
    return sharp(image).removeAlpha().extract(cut).blur(LETTER_EDGE).raw().toBuffer();
  });
};

/**
 * How large the share of two images is that clearly differs, of a part of each that is equally large.
 */
export const pixelDifference = Effect.fn('pixelDifference')(function* (first: readonly [string | Uint8Array, Cut], second: readonly [string | Uint8Array, Cut]) {
  const [one, other] = yield* Effect.all([colorsIn(...first), colorsIn(...second)], {
    concurrency: 2,
  });

  const different = Array.filter(Array.fromIterable(one), (color, index) => {
    return Math.abs(color - (other[index] ?? Number.Number.POSITIVE_INFINITY)) > VISIBLE;
  });

  return different.length / one.length;
});
