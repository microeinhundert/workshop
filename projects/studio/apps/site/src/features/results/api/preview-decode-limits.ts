import { Array, ByteSize, Number } from 'effect';

import { MAX_RESULT_BYTES } from '#src/features/generations/api/bfl-result-download-limit.ts';
import { DETAIL_PREVIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';

/**
 * The memory of a Workers isolate, in bytes (128 MiB), which every request of the isolate shares.
 */
export const WORKER_MEMORY_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(128));

/**
 * What one preview render may hold in memory at its worst, in bytes (96 MiB): the isolate's memory minus 32 MiB of
 * headroom for the runtime, the bundle and the other requests' working sets, which the codec permit keeps from
 * decoding at the same time.
 */
export const CODEC_MEMORY_BUDGET_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(96));

/**
 * Bytes a decoded pixel takes: four channels of eight bits.
 */
const DECODED_BYTES_PER_PIXEL = 4;

/**
 * The widest preview, in pixels: the widest detail width.
 */
const PREVIEW_MAX_WIDTH = Array.reduce(DETAIL_PREVIEW_WIDTHS, 0, Number.max);

/**
 * The tallest preview, in pixels: a 4:5 frame of the widest preview, the tallest shape a tile is cropped to. The
 * renderer scales a taller image down to fit it.
 */
export const PREVIEW_MAX_HEIGHT = (PREVIEW_MAX_WIDTH * 5) / 4;

/**
 * The most bytes the resized frame of a preview takes, and so its encoded preview, which is no larger than the frame it
 * encodes.
 */
const PREVIEW_FRAME_BYTES = PREVIEW_MAX_WIDTH * PREVIEW_MAX_HEIGHT * DECODED_BYTES_PER_PIXEL;

/**
 * The decoding limits of an original.
 */
export interface PreviewDecodeLimits {
  readonly maxDecodedBytes: number;
  readonly maxFrames: number;
  readonly maxHeight: number;
  readonly maxInputBytes: number;
  readonly maxPixels: number;
  readonly maxWidth: number;
}

/**
 * Decoding limits for an original of `inputBytes` bytes that keep a hostile or oversized original from exhausting
 * Worker memory. A render holds the original, its decoded frame, the resized frame and the encoded preview at once; the
 * resized frame and the encoded preview are bounded by the largest preview, not by the original, so the pixels left to
 * the decoded frame are what {@link CODEC_MEMORY_BUDGET_BYTES} leaves after the original and those two. A phone photo
 * of a few MiB keeps room for tens of megapixels, while an original of the largest size (48 MiB) keeps about two. An
 * original larger than that is counted as the largest size, and `maxInputBytes` makes the codec refuse it before it
 * decodes anything, so it has no preview.
 */
export const previewDecodeLimits = (inputBytes: number): PreviewDecodeLimits => {
  const frameBytes = CODEC_MEMORY_BUDGET_BYTES - Number.min(inputBytes, MAX_RESULT_BYTES) - 2 * PREVIEW_FRAME_BYTES;
  const maxPixels = Number.max(1, Math.floor(frameBytes / DECODED_BYTES_PER_PIXEL));

  return {
    maxDecodedBytes: maxPixels * DECODED_BYTES_PER_PIXEL,
    maxFrames: 1,
    maxHeight: 8192,
    maxInputBytes: MAX_RESULT_BYTES,
    maxPixels,
    maxWidth: 8192,
  };
};

/**
 * The most memory, in bytes, a render of an original of `inputBytes` bytes within the given limits holds at once: the
 * original, the decoded frame, the resized frame (no larger than the decoded frame or the largest preview) and the
 * encoded preview.
 */
export const previewWorstCaseBytes = (inputBytes: number, { maxDecodedBytes }: Pick<PreviewDecodeLimits, 'maxDecodedBytes'>) => {
  return inputBytes + maxDecodedBytes + 2 * Number.min(maxDecodedBytes, PREVIEW_FRAME_BYTES);
};
