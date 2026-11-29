import { Array, Bytes, Option, Predicate } from 'effect';

import { uint16 } from '#src/features/images/lib/big-endian.ts';

/**
 * Marker byte of the start-of-scan segment, after which entropy-coded data follows instead of segments.
 */
const START_OF_SCAN = 0xda;

/**
 * Largest profile slice one APP2 segment carries after its 14-byte `ICC_PROFILE` header.
 */
const ICC_CHUNK_BYTES = 65_519;

/**
 * One JPEG marker segment before the image data: its marker byte and its payload without the length field.
 */
export interface JpegSegment {
  readonly marker: number;
  readonly payload: Uint8Array;
}

/**
 * Encodes one marker segment with its length field.
 */
const jpegSegment = ({ marker, payload }: JpegSegment) => {
  return Bytes.concat([Uint8Array.of(0xff, marker), uint16(payload.length + 2), payload]);
};

/**
 * The JPEG with the given segments inserted right after its start-of-image marker.
 */
export const withJpegSegments = (jpeg: Uint8Array, segments: readonly JpegSegment[]) => {
  return Bytes.concat([jpeg.subarray(0, 2), ...Array.map(segments, jpegSegment), jpeg.subarray(2)]);
};

/**
 * An APP1 EXIF segment holding one big-endian IFD entry that sets the orientation tag.
 */
export const exifOrientation = (orientation: number): JpegSegment => {
  const tiff = Uint8Array.of(0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0);

  return {
    marker: 0xe1,
    payload: Bytes.concat([new TextEncoder().encode('Exif\0\0'), tiff]),
  };
};

/**
 * An APP2 Multi-Picture Format index, as phone cameras write for a depth or gain map, holding one big-endian IFD
 * entry that sets the number of images the file contains.
 */
export const multiPictureIndex = (imageCount: number): JpegSegment => {
  const tiff = Uint8Array.of(0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0xb0, 0x01, 0, 4, 0, 0, 0, 1, 0, 0, 0, imageCount, 0, 0, 0, 0);

  return {
    marker: 0xe2,
    payload: Bytes.concat([new TextEncoder().encode('MPF\0'), tiff]),
  };
};

/**
 * An APP1 XMP packet that carries GPS coordinates.
 */
export const XMP_WITH_GPS: JpegSegment = {
  marker: 0xe1,
  payload: new TextEncoder().encode('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><exif:GPSLatitude>48,8.5N</exif:GPSLatitude></x:xmpmeta>'),
};

/**
 * An APP13 Photoshop segment holding an empty IPTC resource block.
 */
export const IPTC_RECORD: JpegSegment = {
  marker: 0xed,
  payload: Bytes.concat([new TextEncoder().encode('Photoshop 3.0\u00008BIM'), Uint8Array.of(4, 4, 0, 0, 0, 0, 0, 0)]),
};

/**
 * The APP2 segments that embed an ICC profile, split into numbered slices as the ICC specification defines.
 */
export const iccSegments = (profile: Uint8Array): readonly JpegSegment[] => {
  const count = Math.ceil(profile.length / ICC_CHUNK_BYTES);

  return Array.makeBy(count, (index) => {
    const slice = profile.subarray(index * ICC_CHUNK_BYTES, (index + 1) * ICC_CHUNK_BYTES);

    return {
      marker: 0xe2,
      payload: Bytes.concat([new TextEncoder().encode('ICC_PROFILE\0'), Uint8Array.of(index + 1, count), slice]),
    };
  });
};

/**
 * Reads the segment at the given offset, or nothing once the scan data or the end of the bytes is reached.
 */
const segmentAt = (jpeg: Uint8Array, offset: number): Option.Option<readonly [JpegSegment, number]> => {
  const marker = jpeg[offset + 1];

  if (jpeg[offset] !== 0xff || Predicate.isUndefined(marker) || marker === START_OF_SCAN || offset + 4 > jpeg.length) {
    return Option.none();
  }

  const length = new DataView(jpeg.buffer, jpeg.byteOffset + offset + 2, 2).getUint16(0);

  return Option.some([
    {
      marker,
      payload: jpeg.subarray(offset + 4, offset + 2 + length),
    },
    offset + 2 + length,
  ]);
};

/**
 * Every marker segment between the start-of-image marker and the scan data, in file order.
 */
export const jpegSegments = (jpeg: Uint8Array): readonly JpegSegment[] => {
  return Array.unfold(2, (offset) => {
    return segmentAt(jpeg, offset);
  });
};
