import { Array, Bytes, Data, Function, HashSet, Iterable, Option, pipe, Predicate, Result, Tuple } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The eight magic bytes every PNG file starts with.
 */
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/**
 * Bytes needed to read the PNG signature and the complete IHDR chunk.
 */
const PNG_HEADER_LENGTH = 45;

/**
 * Chunk type of the PNG header chunk, `IHDR` in ASCII.
 */
const PNG_IHDR_TYPE = Uint8Array.of(73, 72, 68, 82);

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
 * Start-of-frame markers (0xC0 to 0xCF except DHT 0xC4, JPG 0xC8 and DAC 0xCC) of every coding process, whose segment
 * holds the image dimensions.
 */
export const JPEG_FRAME_MARKERS = HashSet.make(192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207);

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
 * Pixel width and height of an image, read from its header.
 */
export type ImageSize = readonly [width: number, height: number];

/**
 * Views the bytes as a DataView for big-endian integer reads.
 */
const dataView = (data: Uint8Array) => {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
};

/**
 * Reads a big-endian 16-bit integer, the byte order JPEG segments use.
 */
export const readUint16 = (data: Uint8Array, offset: number) => {
  return dataView(data).getUint16(offset);
};

/**
 * Whether the bytes start with the PNG signature.
 */
const hasPngSignature = (data: Uint8Array) => {
  return Array.every(PNG_SIGNATURE, (byte, index) => {
    return data[index] === byte;
  });
};

/**
 * Whether the bytes are long enough for the signature and the complete IHDR chunk.
 */
const hasPngHeaderLength: Predicate.Predicate<Uint8Array> = ({ length }) => {
  return length >= PNG_HEADER_LENGTH;
};

/**
 * Whether the IHDR chunk declares its fixed data length.
 */
const hasIhdrLength: Predicate.Predicate<Uint8Array> = (data) => {
  return dataView(data).getUint32(8) === PNG_IHDR_LENGTH;
};

/**
 * Whether the chunk after the signature is of the IHDR type.
 */
const hasIhdrType: Predicate.Predicate<Uint8Array> = (data) => {
  return Bytes.Equivalence(data.subarray(12, 16), PNG_IHDR_TYPE);
};

/**
 * Whether the bytes start with a PNG signature followed by a complete IHDR chunk.
 */
const isPngHeader: Predicate.Predicate<Uint8Array> = pipe(hasPngHeaderLength, Predicate.and(hasPngSignature), Predicate.and(hasIhdrLength), Predicate.and(hasIhdrType));

/**
 * Whether the bytes start with the JPEG start-of-image marker followed by the prefix of the next marker.
 */
const isJpegStart = (data: Uint8Array) => {
  return Bytes.Equivalence(data.subarray(0, 3), Uint8Array.of(JPEG_MARKER_PREFIX, JPEG_START_OF_IMAGE, JPEG_MARKER_PREFIX));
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
type JpegScanStep = Data.TaggedEnum<{
  readonly Continue: {
    readonly next: number;
  };
  readonly Done: {
    readonly size: Option.Option<ImageSize>;
  };
}>;

/**
 * Constructors and matchers of {@link JpegScanStep}.
 */
const JPEG_SCAN_STEP = Data.taggedEnum<JpegScanStep>();

/**
 * Step for a marker with a fixed meaning: a scan end, a standalone marker or a frame header. Returns none
 * for any other segment, which is skipped by its declared length.
 */
const fixedMarkerStep = (data: Uint8Array, markerOffset: number): Option.Option<JpegScanStep> => {
  const marker = data[markerOffset + 1];
  const segmentOffset = markerOffset + 2;

  if (HashSet.has(JPEG_SCAN_END_MARKERS, marker)) {
    return Option.some(
      JPEG_SCAN_STEP.Done({
        size: Option.none(),
      }),
    );
  }

  if (HashSet.has(JPEG_STANDALONE_MARKERS, marker)) {
    return Option.some(
      JPEG_SCAN_STEP.Continue({
        next: segmentOffset,
      }),
    );
  }

  if (HashSet.has(JPEG_FRAME_MARKERS, marker)) {
    return Option.some(
      JPEG_SCAN_STEP.Done({
        size: Option.some([readUint16(data, segmentOffset + 5), readUint16(data, segmentOffset + 3)]),
      }),
    );
  }

  return Option.none();
};

/**
 * Jumps over the segment at the given marker by its declared length, stopping at a malformed length.
 */
const segmentSkipStep = (data: Uint8Array, markerOffset: number): JpegScanStep => {
  const segmentOffset = markerOffset + 2;
  const segmentLength = readUint16(data, segmentOffset);

  if (segmentLength < 2) {
    return JPEG_SCAN_STEP.Done({
      size: Option.none(),
    });
  }

  return JPEG_SCAN_STEP.Continue({
    next: segmentOffset + segmentLength,
  });
};

/**
 * Interprets the JPEG marker at the given offset: stops at a frame header or scan end,
 * skips standalone markers and jumps over any other segment by its declared length.
 */
const jpegSegmentStep = (data: Uint8Array, markerOffset: number): JpegScanStep => {
  return Option.getOrElse(fixedMarkerStep(data, markerOffset), () => {
    return segmentSkipStep(data, markerOffset);
  });
};

/**
 * Advances one byte when the offset is not at a marker or is a fill byte (a marker prefix followed by another);
 * otherwise inspects the marker.
 */
const jpegScanStep = (data: Uint8Array, offset: number): JpegScanStep => {
  if (data[offset] !== JPEG_MARKER_PREFIX || data[offset + 1] === JPEG_MARKER_PREFIX) {
    return JPEG_SCAN_STEP.Continue({
      next: offset + 1,
    });
  }

  return jpegSegmentStep(data, offset);
};

/**
 * Lazily inspects the JPEG markers from the first byte after the start-of-image marker,
 * ending after the first final result or when too few bytes remain for a frame header.
 */
const jpegScanSteps = (data: Uint8Array) => {
  return Iterable.unfold(2, (offset) => {
    if (offset + 9 >= data.length) {
      return Option.none();
    }

    const step = jpegScanStep(data, offset);

    const nextOffset = JPEG_SCAN_STEP.$match(step, {
      Continue: ({ next }) => {
        return next;
      },
      Done: Function.constant(data.length),
    });

    return Option.some(Tuple.make(step, nextOffset));
  });
};

/**
 * Walks the JPEG markers up to the first frame header to find the image dimensions
 * without decoding the image.
 */
const scanJpegSize = (data: Uint8Array): Option.Option<ImageSize> => {
  const done = Iterable.findFirst(jpegScanSteps(data), JPEG_SCAN_STEP.$is('Done'));

  return Option.flatMap(done, ({ size }) => {
    return size;
  });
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
export const requireHeaderDimensions = (data: Uint8Array, mime: string): Result.Result<ImageSize, ValidationError> => {
  return Result.fromOption(imageSize(data, mime), () => {
    return ValidationError.make({
      message: 'Use a valid JPEG or PNG image',
    });
  });
};
