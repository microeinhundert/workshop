import { Effect, flow, Layer, Option, Result, type Scope, Stream } from 'effect';
import { HttpClient } from 'effect/http';
import { MemorySource } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';

import { ATTACHMENT_LIMIT, downloadFailed } from '@/features/drafts/api/attachment-download-limit';
import { decodeFileBinding } from '@/features/drafts/api/attachment-file-binding';
import { attachmentHttpFailure } from '@/features/drafts/api/attachment-http-failure';
import { requireAttachmentMime } from '@/features/drafts/api/attachment-mime-guard';
import { requireAttachmentUrl } from '@/features/drafts/api/attachment-url-guard';
import { MAX_IMAGE_PIXELS, requireImageSize } from '@/features/drafts/model/image-size-limits';
import { checkDownload, readDownload } from '@/shared/api/bounded-download';
import { isSuccessfulStatus, outboundClient } from '@/shared/api/http-client';
import { codecPermit } from '@/shared/api/image-codec-runtime';
import { domain } from '@/shared/lib/effects';
import { Attachments, type ChatImages } from '@/shared/model/chat-images';
import { AttachmentError, AttachmentImageInvalid } from '@/shared/model/errors';
import type { AttachmentFileInput } from '@/shared/model/images';

type ImageCodec = typeof pngCodec;

type DecoderFactory = NonNullable<ImageCodec['createDecoder']>;

/**
 * Decoder limits that keep a hostile image from exhausting worker memory or time.
 */
const DECODE_LIMITS = {
  maxDecodedBytes: 64 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 65_535,
  maxInputBytes: ATTACHMENT_LIMIT.maxBytes,
  maxPixels: MAX_IMAGE_PIXELS,
  maxWidth: 65_535,
};

/**
 * Strict decoding, so truncated or corrupt images are rejected.
 */
const DECODE_OPTIONS = { tolerantDecoding: false };

/**
 * Longest time an attachment download may take before it counts as failed.
 */
const DOWNLOAD_TIMEOUT = '20 seconds';

/**
 * Failure for an image that does not decode completely as a single still frame.
 */
const invalidImage = () => {
  return AttachmentError.make({ message: 'Use a complete, valid JPEG or PNG still photo.', reason: AttachmentImageInvalid.make() });
};

/**
 * Codec for the detected MIME type; anything that is not PNG was detected as JPEG.
 */
const codecFor = (mime: string): ImageCodec => {
  if (mime === 'image/png') {
    return pngCodec;
  }

  return jpegCodec;
};

/**
 * Fails for animated images, which the provider cannot use; a codec that reports no frame
 * count decodes a still image.
 */
const requireSingleFrame = (frames: number | undefined): Result.Result<void, AttachmentError> => {
  const isAnimated = Option.exists(Option.fromUndefinedOr(frames), (count) => {
    return count !== 1;
  });

  if (isAnimated) {
    return Result.fail(invalidImage());
  }

  return Result.void;
};

/**
 * Returns the codec's decoder factory, failing when the codec cannot decode.
 */
const requireDecoderFactory = (codec: ImageCodec) => {
  return Effect.fromOption(Option.fromUndefinedOr(codec.createDecoder?.bind(codec))).pipe(Effect.mapError(invalidImage));
};

/**
 * Decodes the whole image without keeping the pixels, proving the file is complete and
 * valid before it is stored.
 */
const decodeEveryPixel = Effect.fnUntraced(function* (codec: ImageCodec, createDecoder: DecoderFactory, source: MemorySource) {
  const metadata = yield* Effect.tryPromise({
    catch: invalidImage,
    try: (signal) => {
      return codec.metadata(source, DECODE_LIMITS, { ...DECODE_OPTIONS, signal });
    },
  });

  yield* Effect.fromResult(requireSingleFrame(metadata.frames));

  const decoder = yield* Effect.tryPromise({
    catch: invalidImage,
    try: (signal) => {
      return createDecoder(source, DECODE_LIMITS, { ...DECODE_OPTIONS, signal });
    },
  });

  yield* Stream.fromAsyncIterable(decoder.decode(), invalidImage).pipe(Stream.runDrain);
});

/**
 * Decode every pixel block without retaining/re-encoding the original upload.
 */
const validateUpload = Effect.fn('Attachments.validate')(function* (data: Uint8Array, mime: string) {
  yield* Effect.fromResult(requireImageSize(data, mime));
  const codec = codecFor(mime);
  const source = new MemorySource(data);
  const createDecoder = yield* requireDecoderFactory(codec);
  yield* codecPermit.withPermit(decodeEveryPixel(codec, createDecoder, source));
});

/**
 * The attachment host's HTTP client: transport failures become download failures, and any status other than 2xx,
 * redirects included, fails with an attachment HTTP diagnostic before the body is read.
 */
const attachmentClient = (client: HttpClient.HttpClient) => {
  return outboundClient(client).pipe(
    HttpClient.transformResponse(Effect.mapError(downloadFailed)),
    HttpClient.filterOrFail((response) => {
      return isSuccessfulStatus(response.status);
    }, attachmentHttpFailure),
  );
};

/**
 * Downloads ChatGPT attachments and validates them as complete JPEG or PNG images.
 */
export class ChatImageSource implements ChatImages {
  /**
   * The attachment source on the application's HTTP client.
   */
  static readonly layer = Layer.effect(
    Attachments,
    HttpClient.HttpClient.useSync((client) => {
      return new ChatImageSource(client);
    }),
  );

  readonly client: HttpClient.HttpClient.With<AttachmentError, Scope.Scope>;

  /**
   * Downloads a native file input from a trusted host within the size limit and timeout
   * and verifies the bytes decode as a valid image. The file input arrives unparsed from
   * the tool call, so it is decoded here, where its precise diagnostics belong.
   */
  readonly download = Effect.fn('ChatImageSource.download')(
    { self: this },
    function* (file: AttachmentFileInput) {
      const url = yield* domain(() => {
        return Result.flatMap(decodeFileBinding(file), requireAttachmentUrl);
      });

      const response = yield* this.client.get(url);
      yield* checkDownload(response, ATTACHMENT_LIMIT);
      const data = yield* readDownload(response, ATTACHMENT_LIMIT);

      const mime = yield* domain(() => {
        return requireAttachmentMime(data);
      });

      yield* validateUpload(data, mime);

      return { data, mime };
    },
    // The scope releases the response stream even when a check fails before the body is read.
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: DOWNLOAD_TIMEOUT,
      orElse: flow(downloadFailed, Effect.fail),
    }),
  );

  /**
   * Uses the given HTTP client, which tests back with a stub.
   */
  constructor(client: HttpClient.HttpClient) {
    this.client = attachmentClient(client);
  }
}
