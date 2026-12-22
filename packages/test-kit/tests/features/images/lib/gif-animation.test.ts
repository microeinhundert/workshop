import { assert, describe, it } from '@effect/vitest';
import { Bytes, Option, Result } from 'effect';

import { animatedGif } from '#src/features/images/lib/gif-animation.ts';

/**
 * What Effect throws where a value is asked of a `None`, such as the frame of an image that has none.
 */
const noValue = Result.try(() => {
  return Option.getOrThrow(Option.none());
});

/**
 * A GIF89a signature and the logical screen descriptor of a 1×1 image with a two-color global color table.
 */
const SCREEN = Uint8Array.of(0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0x80, 0, 0);

/**
 * The two-color global color table: black and white.
 */
const GLOBAL_COLORS = Uint8Array.of(0, 0, 0, 255, 255, 255);

/**
 * A NETSCAPE looping application extension, which belongs to the file rather than to a frame.
 */
const LOOPING = Uint8Array.of(0x21, 0xff, 0x0b, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0);

/**
 * A graphic control extension with no delay.
 */
const GRAPHIC_CONTROL = Uint8Array.of(0x21, 0xf9, 4, 0, 0, 0, 0, 0);

/**
 * The image descriptor of a 1×1 image without a local color table, its LZW minimum code size and one data sub-block.
 */
const IMAGE = Uint8Array.of(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x4c, 1, 0);

/**
 * The same image with a two-color local color table.
 */
const IMAGE_WITH_LOCAL_COLORS = Uint8Array.of(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x80, 0, 0, 0, 255, 255, 255, 2, 2, 0x4c, 1, 0);

/**
 * The GIF trailer.
 */
const TRAILER = Uint8Array.of(0x3b);

describe('GIF animation', () => {
  it('repeats the first frame with its graphic control extension before the trailer', () => {
    const gif = Bytes.concat([SCREEN, GLOBAL_COLORS, LOOPING, GRAPHIC_CONTROL, IMAGE, TRAILER]);

    const animated = animatedGif(gif);

    assert.deepStrictEqual(animated, Bytes.concat([SCREEN, GLOBAL_COLORS, LOOPING, GRAPHIC_CONTROL, IMAGE, GRAPHIC_CONTROL, IMAGE, TRAILER]));
  });

  it('repeats a frame without a graphic control extension as its image alone', () => {
    const gif = Bytes.concat([SCREEN, GLOBAL_COLORS, IMAGE, TRAILER]);

    const animated = animatedGif(gif);

    assert.deepStrictEqual(animated, Bytes.concat([SCREEN, GLOBAL_COLORS, IMAGE, IMAGE, TRAILER]));
  });

  it('repeats the local color table of the first frame with its image', () => {
    const gif = Bytes.concat([SCREEN, GLOBAL_COLORS, GRAPHIC_CONTROL, IMAGE_WITH_LOCAL_COLORS, TRAILER]);

    const animated = animatedGif(gif);

    assert.deepStrictEqual(animated, Bytes.concat([SCREEN, GLOBAL_COLORS, GRAPHIC_CONTROL, IMAGE_WITH_LOCAL_COLORS, GRAPHIC_CONTROL, IMAGE_WITH_LOCAL_COLORS, TRAILER]));
  });

  it('throws for bytes that hold no frame', () => {
    const gif = Bytes.concat([SCREEN, GLOBAL_COLORS, TRAILER]);

    const refused = Result.try(() => {
      return animatedGif(gif);
    });

    assert.deepStrictEqual(refused, noValue);
  });
});
