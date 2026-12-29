import { Array, Effect } from 'effect';
import sharp from 'sharp';

/**
 * A PNG to write: its file, its size and the one grey of all its pixels.
 */
interface GreyImage {
  readonly file: string;
  readonly grey: number;
  readonly height: number;
  readonly width: number;
}

/**
 * A PNG nine pixels wide to write, of a shaft in its middle column: its file, the grey of the shaft in each row from
 * the top, and the greys of the four columns to its left and the four to its right, black where none are given.
 */
interface GreyShaft {
  readonly beside?: readonly number[];
  readonly file: string;
  readonly rows: readonly number[];
}

/**
 * Writes a PNG from the greys of its pixels, row by row from the top left.
 */
const writeGreys = (file: string, greys: readonly number[], width: number) => {
  const pixels = Array.flatMap(greys, (grey) => {
    return Array.replicate(grey, 3);
  });

  return Effect.promise(() => {
    return sharp(Uint8Array.from(pixels), {
      raw: {
        channels: 3,
        height: greys.length / width,
        width,
      },
    })
      .png()
      .toFile(file);
  });
};

/**
 * Writes a PNG of the given size whose pixels are all of one grey.
 */
export const writeGrey = Effect.fnUntraced(function* ({ file, grey, height, width }: GreyImage) {
  yield* writeGreys(file, Array.replicate(grey, width * height), width);
});

/**
 * Writes a PNG of a shaft standing in the middle one of nine columns.
 */
export const writeGreyShaft = Effect.fnUntraced(function* ({ beside = Array.replicate(0, 8), file, rows }: GreyShaft) {
  const greys = Array.flatMap(rows, (grey) => {
    return [...Array.take(beside, 4), grey, ...Array.drop(beside, 4)];
  });

  yield* writeGreys(file, greys, 9);
});
