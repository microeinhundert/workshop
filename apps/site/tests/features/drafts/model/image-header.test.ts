import { describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { uint16 } from '@microeinhundert/test-kit/features/images/lib/big-endian.ts';
import { Bytes } from 'effect';

import { requireHeaderDimensions } from '#src/features/drafts/model/image-header.ts';

/**
 * The start-of-image marker every JPEG opens with.
 */
const START_OF_IMAGE = Uint8Array.of(0xff, 0xd8);

/**
 * An empty start-of-scan segment followed by a few bytes of scan data.
 */
const START_OF_SCAN = Uint8Array.of(0xff, 0xda, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0);

/**
 * A three-component frame header of the given start-of-frame marker and size.
 */
const frameHeader = (marker: number, width: number, height: number) => {
  return Bytes.concat([Uint8Array.of(0xff, marker), uint16(17), Uint8Array.of(8), uint16(height), uint16(width), Uint8Array.of(3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1)]);
};

/**
 * The header of a JPEG whose frame header follows the given bytes after the start-of-image marker.
 */
const jpegHeader = (prefix: Uint8Array, frame: Uint8Array) => {
  return Bytes.concat([START_OF_IMAGE, prefix, frame, START_OF_SCAN]);
};

describe('JPEG image headers', () => {
  it('reads the size of an arithmetic-coded frame', () => {
    const header = jpegHeader(new Uint8Array(), frameHeader(0xc9, 640, 480));

    assertSuccess(requireHeaderDimensions(header, 'image/jpeg'), [640, 480]);
  });

  it('reads the size of a lossless frame', () => {
    const header = jpegHeader(new Uint8Array(), frameHeader(0xc3, 512, 384));

    assertSuccess(requireHeaderDimensions(header, 'image/jpeg'), [512, 384]);
  });

  it('reads the size past fill bytes before the frame marker', () => {
    const header = jpegHeader(Uint8Array.of(0xff, 0xff), frameHeader(0xc0, 800, 600));

    assertSuccess(requireHeaderDimensions(header, 'image/jpeg'), [800, 600]);
  });
});
