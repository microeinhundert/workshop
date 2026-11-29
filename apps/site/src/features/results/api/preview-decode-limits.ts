import { MAX_RESULT_BYTES } from '#src/features/generations/api/bfl-result-download-limit.ts';

/**
 * The memory of a Workers isolate, in bytes (128 MiB), which every request of the isolate shares.
 */
export const WORKER_MEMORY_BYTES = 128 * 1024 * 1024;

/**
 * What one preview render may hold in memory at its worst, in bytes (96 MiB): the isolate's memory minus 32 MiB of
 * headroom for the runtime, the bundle and the other requests' working sets, which the codec permit keeps from
 * decoding at the same time.
 */
export const CODEC_MEMORY_BUDGET_BYTES = 96 * 1024 * 1024;

/**
 * Bytes a decoded pixel takes: four channels of eight bits.
 */
const DECODED_BYTES_PER_PIXEL = 4;

/**
 * The buffers a render holds at once beyond the original: the decoded frame, the resized frame and the encoded preview.
 * A resize never enlarges and an encoding is no larger than its frame, so each is at most the decoded frame.
 */
const FRAME_BUFFERS = 3;

/**
 * The most pixels an original may have so that its worst case fits {@link CODEC_MEMORY_BUDGET_BYTES}: the budget left by
 * the largest original, divided over the frame-sized buffers. An original of 2048 by 2048 pixels is the limit exactly.
 */
const MAX_PIXELS = Math.floor((CODEC_MEMORY_BUDGET_BYTES - MAX_RESULT_BYTES) / (FRAME_BUFFERS * DECODED_BYTES_PER_PIXEL));

/**
 * Decoding limits that keep a hostile or oversized original from exhausting Worker memory: an original within them
 * takes at most {@link previewWorstCaseBytes} to render.
 */
export const PREVIEW_DECODE_LIMITS = {
  maxDecodedBytes: MAX_PIXELS * DECODED_BYTES_PER_PIXEL,
  maxFrames: 1,
  maxHeight: 8192,
  maxInputBytes: MAX_RESULT_BYTES,
  maxPixels: MAX_PIXELS,
  maxWidth: 8192,
};

/**
 * The most memory, in bytes, a render of an original within the given limits holds at once: the original, plus the
 * decoded frame, the resized frame and the encoded preview.
 */
export const previewWorstCaseBytes = ({ maxDecodedBytes, maxInputBytes }: Pick<typeof PREVIEW_DECODE_LIMITS, 'maxDecodedBytes' | 'maxInputBytes'>) => {
  return maxInputBytes + FRAME_BUFFERS * maxDecodedBytes;
};
