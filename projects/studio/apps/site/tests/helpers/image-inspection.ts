import { Array, Bytes, ByteSize, Effect, Function, Match, Option, Result, Stream } from 'effect';
import { createImageLibrary, MemorySource } from 'purejsimage/browser';
import { allCodecs } from 'purejsimage/codecs/all';
import { jpegCodec } from 'purejsimage/codecs/jpeg';

import { UprightJpegNormalizer } from '#src/features/drafts/api/upright-jpeg-normalizer.ts';
import { requireHeaderDimensions } from '#src/features/drafts/model/image-header.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';

/**
 * Image codecs that decode and encode every stable format purejsimage supports.
 */
const CODECS = createImageLibrary({
  codecs: allCodecs,
});

/**
 * Generous decoder limits for the small images tests inspect.
 */
const INSPECTION_LIMITS = {
  maxDecodedBytes: ByteSize.toNumberUnsafe(ByteSize.mebibytes(256)),
  maxFrames: 1,
  maxHeight: 16_384,
  maxInputBytes: ByteSize.toNumberUnsafe(ByteSize.mebibytes(64)),
  maxPixels: 64_000_000,
  maxWidth: 16_384,
};

/**
 * The JPEG codec's optional operations, which the bundled codec implements; a missing one fails the test loudly.
 */
const JPEG_OPERATIONS = Effect.orDie(
  Effect.all(
    {
      createDecoder: Effect.fromOption(Option.fromUndefinedOr(jpegCodec.createDecoder?.bind(jpegCodec))),
      preservedMetadata: Effect.fromOption(Option.fromUndefinedOr(jpegCodec.preservedMetadata?.bind(jpegCodec))),
    },
    {
      concurrency: 1,
    },
  ),
);

/**
 * The decoded samples of an image: its size, its interleaved 8-bit channels and how many channels a pixel has.
 */
export interface DecodedPixels {
  readonly channels: number;
  readonly data: Uint8Array;
  readonly height: number;
  readonly width: number;
}

/**
 * Width and height of an encoded JPEG or PNG.
 */
export const dimensionsOf = (bytes: Uint8Array) => {
  return Result.getOrThrow(requireHeaderDimensions(bytes, 'image/jpeg'));
};

/**
 * Decodes an encoded image for inspection or re-encoding.
 */
export const openImage = (bytes: Uint8Array) => {
  return Effect.promise(() => {
    return CODECS.open(bytes);
  });
};

/**
 * Metadata of an encoded image, such as its dimensions and alpha channel.
 */
export const metadataOf = Effect.fn('metadataOf')(function* (bytes: Uint8Array) {
  const image = yield* openImage(bytes);

  return yield* Effect.promise(() => {
    return image.metadata();
  });
});

/**
 * The image re-encoded as a plain JPEG with the given quality and no metadata.
 */
export const jpegOf = Effect.fn('jpegOf')(function* (bytes: Uint8Array, quality: number) {
  const image = yield* openImage(bytes);

  return yield* Effect.promise(() => {
    return image
      .jpeg({
        quality,
      })
      .toBuffer();
  });
});

/**
 * The ICC profile a JPEG embeds, reassembled from its APP2 segments, or none.
 */
export const iccProfileOf = Effect.fn('iccProfileOf')(function* (jpeg: Uint8Array) {
  const { preservedMetadata } = yield* JPEG_OPERATIONS;

  const preserved = yield* Effect.promise(() => {
    return preservedMetadata(new MemorySource(jpeg), INSPECTION_LIMITS, {
      exif: false,
      icc: true,
    });
  });

  return Option.fromUndefinedOr(preserved.icc);
});

/**
 * Decodes every pixel of a JPEG without applying its ICC profile, so the samples are those the file stores.
 */
export const pixelsOf = Effect.fn('pixelsOf')(function* (jpeg: Uint8Array) {
  const { createDecoder } = yield* JPEG_OPERATIONS;

  const decoder = yield* Effect.promise(() => {
    return createDecoder(new MemorySource(jpeg), INSPECTION_LIMITS, {
      preserveIcc: true,
    });
  });

  const blocks = yield* Stream.fromAsyncIterable(decoder.decode(), Function.identity).pipe(Stream.runCollect, Effect.orDie);

  const decoded: DecodedPixels = {
    channels: Match.value(decoder.pixelFormat).pipe(Match.when('gray8', Function.constant(1)), Match.orElse(Function.constant(3))),
    data: Bytes.concat(
      Array.map(Array.fromIterable(blocks), (block) => {
        return block.data.slice(0, block.stride * block.height);
      }),
    ),
    height: decoder.height,
    width: decoder.width,
  };

  return decoded;
});

/**
 * The samples of the pixel at the given column and row.
 */
export const pixelAt = ({ channels, data, width }: DecodedPixels, x: number, y: number) => {
  const start = (y * width + x) * channels;

  return Array.fromIterable(data.subarray(start, start + channels));
};

/**
 * The first sample of the pixel at the given column and row, or 0 when the pixel has none.
 */
export const firstSampleAt = (pixels: DecodedPixels, x: number, y: number) => {
  return Option.getOrElse(Array.head(pixelAt(pixels, x, y)), Function.constant(0));
};

/**
 * The upright JPEG Studio stores and sends for an uploaded fixture PNG.
 */
export const storedFormOf = (png: Uint8Array) => {
  return Effect.flatMap(CodecPermit.make, (permit) => {
    return new UprightJpegNormalizer(permit).normalize({
      data: png,
      mime: 'image/png',
    });
  });
};
