import { HashSet, Option, Result } from 'effect';

import { requireImageRole } from '@/features/drafts/model/guards';
import { ValidationError } from '@/shared/model/domain-errors';

export const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const PNG_HEADER_LENGTH = 45;

const PNG_IHDR_LENGTH = 13;

const JPEG_MARKER_PREFIX = 255;

const JPEG_START_OF_IMAGE = 216;

const JPEG_FRAME_MARKERS = HashSet.make(192, 193, 194);

const JPEG_SCAN_END_MARKERS = HashSet.make(217, 218);

const JPEG_STANDALONE_MARKERS = HashSet.make(216, 0);

const IMAGE_MIME_TYPES = HashSet.make('image/jpeg', 'image/png');

const MIN_IMAGE_SIDE = 256;

const MAX_IMAGE_PIXELS = 16_000_000;

type ImageSize = readonly [width: number, height: number];

const dataView = (data: Uint8Array) => {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
};

const readUint16 = (data: Uint8Array, offset: number) => {
  return data[offset] * 256 + data[offset + 1];
};

const hasPngSignature = (data: Uint8Array) => {
  return PNG_SIGNATURE.every((byte, index) => {
    return data[index] === byte;
  });
};

const isPngHeader = (data: Uint8Array) => {
  return data.length >= PNG_HEADER_LENGTH && hasPngSignature(data) && dataView(data).getUint32(8) === PNG_IHDR_LENGTH && String.fromCodePoint(...data.subarray(12, 16)) === 'IHDR';
};

const isJpegStart = (data: Uint8Array) => {
  return data[0] === JPEG_MARKER_PREFIX && data[1] === JPEG_START_OF_IMAGE;
};

const pngSize = (data: Uint8Array): ImageSize => {
  const view = dataView(data);
  return [view.getUint32(16), view.getUint32(20)];
};

const scanJpegSize = (data: Uint8Array): Option.Option<ImageSize> => {
  let offset = 2;
  while (offset + 9 < data.length) {
    if (data[offset] !== JPEG_MARKER_PREFIX) {
      offset += 1;
      continue;
    }
    const marker = data[offset + 1];
    offset += 2;
    if (HashSet.has(JPEG_SCAN_END_MARKERS, marker)) {
      return Option.none();
    }
    if (HashSet.has(JPEG_STANDALONE_MARKERS, marker)) {
      continue;
    }
    if (HashSet.has(JPEG_FRAME_MARKERS, marker)) {
      return Option.some([readUint16(data, offset + 5), readUint16(data, offset + 3)]);
    }
    const segmentLength = readUint16(data, offset);
    if (segmentLength < 2) {
      return Option.none();
    }
    offset += segmentLength;
  }
  return Option.none();
};

const imageSize = (data: Uint8Array, mime: string): Option.Option<ImageSize> => {
  if (mime === 'image/png' && isPngHeader(data)) {
    return Option.some(pngSize(data));
  }
  if (mime === 'image/jpeg' && isJpegStart(data)) {
    return scanJpegSize(data);
  }
  return Option.none();
};

export const imageDimensions = (data: Uint8Array, mime: string): Result.Result<ImageSize, ValidationError> => {
  const size = imageSize(data, mime);
  if (Option.isNone(size)) {
    return Result.fail(new ValidationError('Use a valid JPEG or PNG image'));
  }
  return Result.succeed(size.value);
};

const requireImageMime = (mime: string): Result.Result<void, ValidationError> => {
  if (!HashSet.has(IMAGE_MIME_TYPES, mime)) {
    return Result.fail(new ValidationError('Invalid image format'));
  }
  return Result.void;
};

export const requireImageFormat = (role: string, mime: string) => {
  return Result.gen(function* () {
    yield* requireImageRole(role);
    yield* requireImageMime(mime);
  });
};

export const requireImageDimensions = (width: number, height: number): Result.Result<void, ValidationError> => {
  if (width < MIN_IMAGE_SIDE || height < MIN_IMAGE_SIDE || width * height > MAX_IMAGE_PIXELS) {
    return Result.fail(new ValidationError('Images must be at least 256×256 and at most 16 megapixels'));
  }
  return Result.void;
};
