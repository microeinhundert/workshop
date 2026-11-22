import { Bytes, Option } from 'effect';

/**
 * Bytes of the GIF signature and the logical screen descriptor, after which the global color table follows.
 */
const SCREEN_DESCRIPTOR_END = 13;

/**
 * Byte that introduces an extension block.
 */
const EXTENSION = 0x21;

/**
 * Label of the graphic control extension, which sets the delay and disposal of the frame after it.
 */
const GRAPHIC_CONTROL = 0xf9;

/**
 * Byte that introduces an image descriptor.
 */
const IMAGE_DESCRIPTOR = 0x2c;

/**
 * Bytes of an image descriptor, its introducer included, before its local color table.
 */
const IMAGE_DESCRIPTOR_LENGTH = 10;

/**
 * Byte range of one frame: an optional graphic control extension and the image after it.
 */
interface FrameRange {
  readonly end: number;
  readonly start: number;
}

/**
 * Bytes of the color table a packed-fields byte announces, or 0 when its flag bit is clear.
 */
const colorTableLength = (packedFields: number) => {
  if ((packedFields & 0x80) === 0) {
    return 0;
  }

  return 3 * 2 ** ((packedFields & 0x07) + 1);
};

/**
 * Offset just past the chain of data sub-blocks starting at the given offset, which ends with an empty sub-block.
 */
const subBlocksEnd = (gif: Uint8Array, offset: number): number => {
  const size = gif[offset] ?? 0;

  if (size === 0) {
    return offset + 1;
  }

  return subBlocksEnd(gif, offset + 1 + size);
};

/**
 * Offset just past the image whose descriptor starts at the given offset: its local color table, its LZW minimum
 * code size and its data sub-blocks.
 */
const imageEnd = (gif: Uint8Array, offset: number) => {
  const localTable = colorTableLength(gif[offset + 9] ?? 0);

  return subBlocksEnd(gif, offset + IMAGE_DESCRIPTOR_LENGTH + localTable + 1);
};

/**
 * The first frame from the block at the given offset on, skipping extensions that do not belong to a frame.
 */
const frameFrom = (gif: Uint8Array, offset: number): Option.Option<FrameRange> => {
  if (gif[offset] === IMAGE_DESCRIPTOR) {
    return Option.some({
      end: imageEnd(gif, offset),
      start: offset,
    });
  }

  if (gif[offset] !== EXTENSION) {
    return Option.none();
  }

  const next = subBlocksEnd(gif, offset + 2);

  if (gif[offset + 1] === GRAPHIC_CONTROL && gif[next] === IMAGE_DESCRIPTOR) {
    return Option.some({
      end: imageEnd(gif, next),
      start: offset,
    });
  }

  return frameFrom(gif, next);
};

/**
 * The single-frame GIF made a two-frame animation: its first frame, graphic control extension included, is repeated
 * once before the trailer. Fails loudly for bytes that hold no frame.
 */
export const animatedGif = (gif: Uint8Array) => {
  const firstBlock = SCREEN_DESCRIPTOR_END + colorTableLength(gif[10] ?? 0);
  const { end, start } = Option.getOrThrow(frameFrom(gif, firstBlock));
  const trailer = gif.length - 1;

  return Bytes.concat([gif.subarray(0, trailer), gif.subarray(start, end), gif.subarray(trailer)]);
};
