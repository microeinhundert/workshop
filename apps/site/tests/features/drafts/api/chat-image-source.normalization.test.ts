import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { respondWith } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { iccProfile } from '@studio/test-kit/features/images/lib/icc-profiles.ts';
import { exifOrientation, iccSegments, IPTC_RECORD, type JpegSegment, jpegSegments, withJpegSegments, XMP_WITH_GPS } from '@studio/test-kit/features/images/lib/jpeg-segments.ts';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Array, Effect, Number, Option, Result } from 'effect';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { ImageUpload } from '#src/features/drafts/model/image-upload.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { AttachmentError, AttachmentImageInvalid } from '#src/shared/model/attachment-errors.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { dimensionsOf, iccProfileOf, jpegOf, metadataOf, pixelAt, pixelsOf } from '#tests/helpers/image-inspection.ts';

/**
 * Marker of the APP1 segment, which carries EXIF and XMP.
 */
const APP1 = 0xe1;

/**
 * Marker of the APP2 segment, which carries ICC profile slices.
 */
const APP2 = 0xe2;

/**
 * Marker of the APP13 segment, which carries IPTC.
 */
const APP13 = 0xed;

/**
 * Marker of a quantization table segment.
 */
const DEFINE_QUANTIZATION_TABLE = 0xdb;

/**
 * The luminance DC quantizer of the standard tables scaled to quality 95.
 */
const QUALITY_95_DC_QUANTIZER = 2;

/**
 * The id a normalized upload is stored under.
 */
const IMAGE = ImageIdSchema.make('image-1');

/**
 * A display profile with a gamma that differs from sRGB, standing in for a wide-gamut camera profile.
 */
const CAMERA_PROFILE = iccProfile({
  gamma: 1.8,
});

/**
 * A profile too large for one APP2 segment, so it spans three.
 */
const LARGE_PROFILE = iccProfile({
  filler: 140_000,
});

/**
 * Downloads a chat attachment whose file host serves a copy of the given bytes.
 */
const normalize = Effect.fnUntraced(function* (bytes: Uint8Array) {
  const fetch = respondWith(() => {
    return new Response(new Uint8Array(bytes));
  });

  const client = yield* stubClient(fetch.run);
  const permit = yield* CodecPermit.make;

  return yield* new ChatImageSource(client, permit).download({
    file: imageFile(),
  });
});

/**
 * The marker bytes of a JPEG's segments, in file order.
 */
const markersOf = (jpeg: Uint8Array) => {
  return Array.map(jpegSegments(jpeg), ({ marker }) => {
    return marker;
  });
};

/**
 * The luminance DC quantizer of a JPEG's first quantization table.
 */
const dcQuantizerOf = (jpeg: Uint8Array) => {
  const table = Array.findFirst(jpegSegments(jpeg), ({ marker }) => {
    return marker === DEFINE_QUANTIZATION_TABLE;
  });

  return Option.flatMap(table, ({ payload }) => {
    return Array.get(Array.fromIterable(payload), 1);
  });
};

/**
 * Normalizes a JPEG of the default test image with the given segments after its start-of-image marker.
 */
const normalizeJpegWith = Effect.fnUntraced(function* (segments: readonly JpegSegment[]) {
  const jpeg = yield* jpegOf(png(), 90);

  return yield* normalize(withJpegSegments(jpeg, segments));
});

describe('Chat image source normalization', () => {
  it.effect('stores a PNG as a JPEG whose reference records its type, size and dimensions', () => {
    return Effect.gen(function* () {
      const download = yield* normalize(png());

      const upload = Result.getOrThrow(
        ImageUpload.make({
          ...download,
          role: 'scene',
        }),
      );

      assert.deepStrictEqual(upload.reference(IMAGE), {
        height: 384,
        id: IMAGE,
        mime: 'image/jpeg',
        size: download.data.length,
        width: 512,
      });
    });
  });

  it.effect('encodes PNG and JPEG uploads alike at quality 95', () => {
    return Effect.gen(function* () {
      const lowQualityJpeg = yield* jpegOf(png(), 70);

      const fromPng = yield* normalize(png());
      const fromJpeg = yield* normalize(lowQualityJpeg);

      assertSome(dcQuantizerOf(fromPng.data), QUALITY_95_DC_QUANTIZER);
      assertSome(dcQuantizerOf(fromJpeg.data), QUALITY_95_DC_QUANTIZER);
    });
  });

  it.effect('fills the transparent areas of a PNG with white', () => {
    return Effect.gen(function* () {
      const download = yield* normalize(
        png({
          alpha: 0,
          color: 0,
        }),
      );

      const pixels = yield* pixelsOf(download.data);

      const colors = Array.take(pixelAt(pixels, 100, 100), 3);

      assert.lengthOf(colors, 3);
      assert.isAtLeast(Number.ReducerMin.combineAll(colors), 250);
    });
  });

  it.effect('applies an EXIF rotation to the pixels and keeps no orientation tag', () => {
    return Effect.gen(function* () {
      const download = yield* normalizeJpegWith([exifOrientation(6)]);

      const metadata = yield* metadataOf(download.data);

      assert.deepStrictEqual(dimensionsOf(download.data), [384, 512]);
      assert.isUndefined(metadata.orientation);
    });
  });

  it.effect('drops EXIF, XMP and IPTC metadata while keeping the color profile', () => {
    return Effect.gen(function* () {
      const download = yield* normalizeJpegWith([exifOrientation(1), XMP_WITH_GPS, IPTC_RECORD, ...iccSegments(CAMERA_PROFILE)]);

      const markers = markersOf(download.data);

      assert.notInclude(markers, APP1);
      assert.notInclude(markers, APP13);
      assert.include(markers, APP2);
    });
  });

  it.effect('keeps the ICC profile of a JPEG byte for byte', () => {
    return Effect.gen(function* () {
      const download = yield* normalizeJpegWith(iccSegments(CAMERA_PROFILE));

      const profile = yield* iccProfileOf(download.data);

      assertSome(profile, CAMERA_PROFILE);
    });
  });

  it.effect('carries the ICC profile of a PNG into the JPEG', () => {
    return Effect.gen(function* () {
      const download = yield* normalize(
        png({
          icc: CAMERA_PROFILE,
        }),
      );

      const profile = yield* iccProfileOf(download.data);

      assertSome(profile, CAMERA_PROFILE);
    });
  });

  it.effect('copies a profile spanning several APP2 segments intact and in order', () => {
    return Effect.gen(function* () {
      const download = yield* normalizeJpegWith(iccSegments(LARGE_PROFILE));

      const profile = yield* iccProfileOf(download.data);

      const slices = Array.filter(jpegSegments(download.data), ({ marker }) => {
        return marker === APP2;
      });

      assert.lengthOf(slices, 3);
      assertSome(profile, LARGE_PROFILE);
    });
  });

  it.effect('embeds no profile for an image without one', () => {
    return Effect.gen(function* () {
      const download = yield* normalize(png());

      const profile = yield* iccProfileOf(download.data);

      assertNone(profile);
    });
  });

  it.effect('rejects an image whose color profile cannot travel with JPEG pixels as an invalid image', () => {
    return Effect.gen(function* () {
      const grayProfile = new Uint8Array([...CAMERA_PROFILE.subarray(0, 16), ...new TextEncoder().encode('GRAY'), ...CAMERA_PROFILE.subarray(20)]);

      const failure = yield* Effect.flip(
        normalize(
          png({
            icc: grayProfile,
          }),
        ),
      );

      assert.deepStrictEqual(
        failure,
        AttachmentError.make({
          message: 'Use a complete, valid still image.',
          reason: AttachmentImageInvalid.make(),
        }),
      );
    });
  });
});
