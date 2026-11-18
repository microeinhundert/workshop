import { HashSet, Option, Result } from 'effect';

import { requireImageRole } from '@/features/drafts/model/guards';
import { ValidationError } from '@/shared/model/domain-errors';

/**
 * The eight magic bytes every PNG file starts with.
 */
export const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/**
 * Bytes needed to read the PNG signature and the complete IHDR chunk.
 */
const PNG_HEADER_LENGTH = 45;

/**
 * Data length of a valid IHDR chunk, which carries the image dimensions.
 */
const PNG_IHDR_LENGTH = 13;

/**
 * Byte that introduces every JPEG marker.
 */
const JPEG_MARKER_PREFIX = 255;

/**
 * Marker byte that opens a JPEG file.
 */
const JPEG_START_OF_IMAGE = 216;

/**
 * Start-of-frame markers (baseline, extended and progressive) whose segment holds the
 * image dimensions.
 */
const JPEG_FRAME_MARKERS = HashSet.make(192, 193, 194);

/**
 * End-of-image and start-of-scan markers; reaching one without a frame header means
 * the dimensions are missing.
 */
const JPEG_SCAN_END_MARKERS = HashSet.make(217, 218);

/**
 * Markers that carry no segment length and are skipped on their own.
 */
const JPEG_STANDALONE_MARKERS = HashSet.make(216, 0);

/**
 * Image formats Studio accepts for uploads.
 */
const IMAGE_MIME_TYPES = HashSet.make('image/jpeg', 'image/png');

/**
 * Smallest width or height, in pixels, that still gives the model usable detail.
 */
const MIN_IMAGE_SIDE = 256;

/**
 * Largest pixel count accepted, matching the provider's input limit.
 */
const MAX_IMAGE_PIXELS = 16_000_000;

type ImageSize = readonly [width: number, height: number];

/**
 * Views the bytes as a DataView for big-endian integer reads.
 */
const dataView = (data: Uint8Array) => {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
};

/**
 * Reads a big-endian 16-bit integer, the byte order JPEG segments use.
 */
const readUint16 = (data: Uint8Array, offset: number) => {
  return data[offset] * 256 + data[offset + 1];
};

/**
 * Whether the bytes start with the PNG signature.
 */
export const hasPngSignature = (data: Uint8Array) => {
  return PNG_SIGNATURE.every((byte, index) => {
    return data[index] === byte;
  });
};

/**
 * Whether the bytes start with a PNG signature followed by a complete IHDR chunk.
 */
const isPngHeader = (data: Uint8Array) => {
  return data.length >= PNG_HEADER_LENGTH && hasPngSignature(data) && dataView(data).getUint32(8) === PNG_IHDR_LENGTH && String.fromCodePoint(...data.subarray(12, 16)) === 'IHDR';
};

/**
 * Whether the bytes start with the JPEG start-of-image marker.
 */
const isJpegStart = (data: Uint8Array) => {
  return data[0] === JPEG_MARKER_PREFIX && data[1] === JPEG_START_OF_IMAGE;
};

/**
 * Reads width and height from the IHDR chunk of a PNG header.
 */
const pngSize = (data: Uint8Array): ImageSize => {
  const view = dataView(data);

  return [view.getUint32(16), view.getUint32(20)];
};

/**
 * Outcome of inspecting one position of a JPEG: either the offset to continue at or the
 * final scan result.
 */
type JpegScanStep = { readonly next: number } | { readonly size: Option.Option<ImageSize> };

/**
 * Interprets the JPEG marker at the given offset: stops at a frame header or scan end,
 * skips standalone markers and jumps over any other segment by its declared length.
 */
const jpegSegmentStep = (data: Uint8Array, markerOffset: number): JpegScanStep => {
  const marker = data[markerOffset + 1];
  const segmentOffset = markerOffset + 2;

  if (HashSet.has(JPEG_SCAN_END_MARKERS, marker)) {
    return { size: Option.none() };
  }

  if (HashSet.has(JPEG_STANDALONE_MARKERS, marker)) {
    return { next: segmentOffset };
  }

  if (HashSet.has(JPEG_FRAME_MARKERS, marker)) {
    return { size: Option.some([readUint16(data, segmentOffset + 5), readUint16(data, segmentOffset + 3)]) };
  }

  const segmentLength = readUint16(data, segmentOffset);

  if (segmentLength < 2) {
    return { size: Option.none() };
  }

  return { next: segmentOffset + segmentLength };
};

/**
 * Advances one byte when the offset is not at a marker; otherwise inspects the marker.
 */
const jpegScanStep = (data: Uint8Array, offset: number): JpegScanStep => {
  if (data[offset] !== JPEG_MARKER_PREFIX) {
    return { next: offset + 1 };
  }

  return jpegSegmentStep(data, offset);
};

/**
 * Walks the JPEG markers up to the first frame header to find the image dimensions
 * without decoding the image.
 */
const scanJpegSize = (data: Uint8Array): Option.Option<ImageSize> => {
  let offset = 2;

  while (offset + 9 < data.length) {
    const step = jpegScanStep(data, offset);

    if ('size' in step) {
      return step.size;
    }

    offset = step.next;
  }

  return Option.none();
};

/**
 * Reads the dimensions from the header of a PNG or JPEG whose bytes match its MIME type.
 */
const imageSize = (data: Uint8Array, mime: string): Option.Option<ImageSize> => {
  if (mime === 'image/png' && isPngHeader(data)) {
    return Option.some(pngSize(data));
  }

  if (mime === 'image/jpeg' && isJpegStart(data)) {
    return scanJpegSize(data);
  }

  return Option.none();
};

/**
 * Reads an image's width and height from its header, failing when the bytes are not a
 * valid image of the declared format.
 */
export const imageDimensions = (data: Uint8Array, mime: string): Result.Result<ImageSize, ValidationError> => {
  const size = imageSize(data, mime);

  if (Option.isNone(size)) {
    return Result.fail(new ValidationError('Use a valid JPEG or PNG image'));
  }

  return Result.succeed(size.value);
};

/**
 * Fails unless the MIME type is a supported image format.
 */
const requireImageMime = (mime: string): Result.Result<void, ValidationError> => {
  if (!HashSet.has(IMAGE_MIME_TYPES, mime)) {
    return Result.fail(new ValidationError('Invalid image format'));
  }

  return Result.void;
};

/**
 * Checks that an upload's role and MIME type are both supported.
 */
export const requireImageFormat = (role: string, mime: string) => {
  return Result.gen(function* () {
    yield* requireImageRole(role);
    yield* requireImageMime(mime);
  });
};

/**
 * Fails when an image is too small for useful results or too large for the provider.
 */
export const requireImageDimensions = (width: number, height: number): Result.Result<void, ValidationError> => {
  if (width < MIN_IMAGE_SIDE || height < MIN_IMAGE_SIDE || width * height > MAX_IMAGE_PIXELS) {
    return Result.fail(new ValidationError('Images must be at least 256×256 and at most 16 megapixels'));
  }

  return Result.void;
};
