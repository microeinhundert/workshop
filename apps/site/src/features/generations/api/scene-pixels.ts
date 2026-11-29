import { Array, Bytes, Effect, Function, Option, Stream } from 'effect';
import { type ImageDecoder, type ImageEncoder, MemorySource, type PixelBlock, type PreservedMetadata, Uint8ArraySink } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';

import { MAX_IMAGE_PIXELS } from '#src/features/drafts/model/image-size-limits.ts';
import { UPRIGHT_JPEG_QUALITY } from '#src/shared/api/upright-jpeg.ts';
import { isKeyOf } from '#src/shared/lib/key-of.ts';

/**
 * Decoder limits for a normalized scene: never more pixels or bytes than an upload may have.
 */
const SCENE_LIMITS = {
  maxDecodedBytes: MAX_IMAGE_PIXELS * 3,
  maxFrames: 1,
  maxHeight: 65_535,
  maxInputBytes: 20 * 1024 * 1024,
  maxPixels: MAX_IMAGE_PIXELS,
  maxWidth: 65_535,
};

/**
 * Samples per pixel of the pixel formats a normalized JPEG decodes to.
 */
const CHANNELS = {
  gray8: 1,
  rgb8: 3,
} satisfies {
  readonly [key: string]: number;
};

/**
 * The decoded pixels of a scene: interleaved 8-bit samples, row after row, without padding.
 */
export interface ScenePixels {
  readonly channels: number;
  readonly data: Uint8Array;
  readonly format: PixelBlock['format'];
  readonly height: number;
  readonly width: number;
}

/**
 * A decoded scene with the ICC profile its samples are encoded in, if it has one.
 */
interface DecodedScene {
  readonly icc: Option.Option<Uint8Array>;
  readonly pixels: ScenePixels;
}

/**
 * A horizontal band of a scene to encode: its first row and its samples.
 */
interface SceneBand {
  readonly data: Uint8Array;
  readonly y: number;
}

/**
 * What an encoder writes: the scene's pixel layout and the bands that make up its rows.
 */
interface EncodedFrame {
  readonly bands: readonly SceneBand[];
  readonly pixels: ScenePixels;
}

/**
 * The JPEG codec's optional operations, which the bundled codec implements.
 */
const JPEG_OPERATIONS = Effect.all(
  {
    createDecoder: Effect.fromOption(Option.fromUndefinedOr(jpegCodec.createDecoder?.bind(jpegCodec))),
    createEncoder: Effect.fromOption(Option.fromUndefinedOr(jpegCodec.createEncoder?.bind(jpegCodec))),
    preservedMetadata: Effect.fromOption(Option.fromUndefinedOr(jpegCodec.preservedMetadata?.bind(jpegCodec))),
  },
  {
    concurrency: 1,
  },
);

/**
 * The rows of a decoded block without their stride padding, copied out of the codec's buffer.
 */
const blockRows = (block: PixelBlock, rowBytes: number) => {
  return Bytes.concat(
    Array.makeBy(block.height, (row) => {
      return block.data.slice(row * block.stride, row * block.stride + rowBytes);
    }),
  );
};

/**
 * The preserved metadata of an encoded scene: its ICC profile, or nothing.
 */
const sceneMetadata = (icc: Option.Option<Uint8Array>): PreservedMetadata => {
  return Option.match(icc, {
    onNone: Function.constant({}),
    onSome: (profile) => {
      return {
        icc: profile,
      };
    },
  });
};

/**
 * Reads a scene's ICC profile and opens a strict decoder that leaves its samples in that profile.
 */
const openScene = Effect.fnUntraced(function* <Failure>(source: MemorySource, failure: (cause?: unknown) => Failure) {
  const { createDecoder, preservedMetadata } = yield* Effect.mapError(JPEG_OPERATIONS, failure);

  const metadata = yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return preservedMetadata(source, SCENE_LIMITS, {
        exif: false,
        icc: true,
        signal,
      });
    },
  });

  const decoder = yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return createDecoder(source, SCENE_LIMITS, {
        preserveIcc: true,
        signal,
        tolerantDecoding: false,
      });
    },
  });

  return {
    decoder,
    icc: Option.fromUndefinedOr(metadata.icc),
  };
});

/**
 * Decodes every block of an opened scene into one buffer of unpadded rows.
 */
const readPixels = Effect.fnUntraced(function* <Failure>(decoder: ImageDecoder, failure: (cause?: unknown) => Failure) {
  const channels = yield* Option.liftPredicate(decoder.pixelFormat, isKeyOf(CHANNELS)).pipe(
    Option.map((known) => {
      return CHANNELS[known];
    }),
    Effect.fromOption,
    Effect.mapError(failure),
  );

  const rowBytes = decoder.width * channels;

  const rows = yield* Stream.fromAsyncIterable(decoder.decode(), failure).pipe(
    Stream.map((block) => {
      return blockRows(block, rowBytes);
    }),
    Stream.runCollect,
  );

  const pixels: ScenePixels = {
    channels,
    data: Bytes.concat(Array.fromIterable(rows)),
    format: decoder.pixelFormat,
    height: decoder.height,
    width: decoder.width,
  };

  return pixels;
});

/**
 * Decodes every pixel of a normalized JPEG scene without converting its colors, keeping its ICC profile beside the
 * samples; a codec rejection or an unexpected pixel format becomes the caller's failure.
 */
export const decodeScene = Effect.fnUntraced(function* <Failure>(jpeg: Uint8Array, failure: (cause?: unknown) => Failure) {
  const { decoder, icc } = yield* openScene(new MemorySource(jpeg), failure);
  const pixels = yield* readPixels(decoder, failure);

  const decoded: DecodedScene = {
    icc,
    pixels,
  };

  return decoded;
});

/**
 * Opens a JPEG encoder at Studio's upright quality that embeds the scene's ICC profile, so its colors stay as they
 * were.
 */
const openEncoder = Effect.fnUntraced(function* <Failure>({ icc, pixels }: DecodedScene, sink: Uint8ArraySink, failure: (cause?: unknown) => Failure) {
  const { createEncoder } = yield* Effect.mapError(JPEG_OPERATIONS, failure);

  return yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return createEncoder(sink, {
        height: pixels.height,
        metadata: sceneMetadata(icc),
        options: {
          quality: UPRIGHT_JPEG_QUALITY,
        },
        pixelFormat: pixels.format,
        signal,
        width: pixels.width,
      });
    },
  });
});

/**
 * The pixel block of one band of the scene.
 */
const bandBlock = (pixels: ScenePixels, { data, y }: SceneBand): PixelBlock => {
  const rowBytes = pixels.width * pixels.channels;

  return {
    data,
    format: pixels.format,
    height: data.length / rowBytes,
    stride: rowBytes,
    width: pixels.width,
    x: 0,
    y,
  };
};

/**
 * Writes the non-empty bands to the encoder in order and finishes the file.
 */
const writeBands = Effect.fnUntraced(function* <Failure>(encoder: ImageEncoder, { bands, pixels }: EncodedFrame, failure: (cause?: unknown) => Failure) {
  const filled = Array.filter(bands, ({ data }) => {
    return data.length > 0;
  });

  yield* Effect.forEach(
    filled,
    (band) => {
      return Effect.tryPromise({
        catch: failure,
        try: () => {
          return encoder.write(bandBlock(pixels, band));
        },
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* Effect.tryPromise({
    catch: failure,
    try: () => {
      return encoder.finish();
    },
  });
});

/**
 * Encodes a scene band after band as a JPEG at Studio's upright quality with the scene's ICC profile; a codec
 * rejection becomes the caller's failure.
 */
export const encodeScene = Effect.fnUntraced(function* <Failure>(scene: DecodedScene, bands: readonly SceneBand[], failure: (cause?: unknown) => Failure) {
  const sink = new Uint8ArraySink();
  const encoder = yield* openEncoder(scene, sink, failure);
  yield* writeBands(
    encoder,
    {
      bands,
      pixels: scene.pixels,
    },
    failure,
  );

  return sink.toUint8Array();
});
