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
 * A square PNG to write: its file and the grey of each of its rows of pixels, from the top.
 */
interface GreyRows {
  readonly file: string;
  readonly rows: readonly number[];
}

/**
 * Writes a PNG whose rows of pixels, from the top, are of one grey each.
 */
const writeRows = (file: string, rows: readonly number[], width: number) => {
  const pixels = Array.flatMap(rows, (grey) => {
    return Array.replicate(grey, width * 3);
  });

  return Effect.promise(() => {
    return sharp(Uint8Array.from(pixels), {
      raw: {
        channels: 3,
        height: rows.length,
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
  yield* writeRows(file, Array.replicate(grey, height), width);
});

/**
 * Writes a square PNG whose rows of pixels, from the top, are of the greys given.
 */
export const writeGreyRows = Effect.fnUntraced(function* ({ file, rows }: GreyRows) {
  yield* writeRows(file, rows, rows.length);
});
