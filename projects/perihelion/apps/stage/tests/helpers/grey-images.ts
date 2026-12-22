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
 * Writes a PNG of the given size whose pixels are all of one grey.
 */
export const writeGrey = Effect.fnUntraced(function* ({ file, grey, height, width }: GreyImage) {
  yield* Effect.promise(() => {
    return sharp(Uint8Array.from(Array.replicate(grey, width * height * 3)), {
      raw: {
        channels: 3,
        height,
        width,
      },
    })
      .png()
      .toFile(file);
  });
});
