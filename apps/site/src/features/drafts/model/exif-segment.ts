import { Bytes, HashSet, Iterable, Option } from 'effect';

import { readUint16 } from '#src/features/drafts/model/image-header.ts';

/**
 * Marker of the APP1 segment that carries EXIF data.
 */
const APP1_MARKER = 0xe1;

/**
 * Markers after which no further metadata segment follows: the frame headers and the start of scan.
 */
const IMAGE_DATA_MARKERS = HashSet.make(0xc0, 0xc1, 0xc2, 0xda);

/**
 * The identifier an EXIF APP1 payload starts with, `Exif` and two zero bytes.
 */
const EXIF_IDENTIFIER = Uint8Array.of(0x45, 0x78, 0x69, 0x66, 0, 0);

/**
 * One metadata segment of a JPEG header: its marker and where its payload starts.
 */
interface HeaderSegment {
  readonly marker: number;
  readonly payloadOffset: number;
}

/**
 * The segment at the given offset with the offset of the next one, or none at the image data or a malformed header.
 */
const segmentAt = (data: Uint8Array, offset: number): Option.Option<readonly [HeaderSegment, number]> => {
  const marker = data[offset + 1];

  if (data[offset] !== 0xff || marker === undefined || HashSet.has(IMAGE_DATA_MARKERS, marker) || offset + 4 > data.length) {
    return Option.none();
  }

  const segment: HeaderSegment = {
    marker,
    payloadOffset: offset + 4,
  };

  return Option.some([segment, offset + 2 + readUint16(data, offset + 2)]);
};

/**
 * Whether a JPEG header carries an EXIF segment, which may hold an orientation the pixels do not yet apply. Images
 * Studio normalized never carry one, so a stored JPEG without it is already upright.
 */
export const hasExifSegment = (data: Uint8Array) => {
  const segments = Iterable.unfold(2, (offset) => {
    return segmentAt(data, offset);
  });

  return Iterable.some(segments, ({ marker, payloadOffset }) => {
    return marker === APP1_MARKER && Bytes.Equivalence(data.subarray(payloadOffset, payloadOffset + EXIF_IDENTIFIER.length), EXIF_IDENTIFIER);
  });
};
