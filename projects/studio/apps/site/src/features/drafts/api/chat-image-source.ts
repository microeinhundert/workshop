import { Duration, Effect, flow, Layer, Predicate, Result, type Scope } from 'effect';
import { HttpClient } from 'effect/http';

import { ATTACHMENT_LIMIT, downloadFailed } from '#src/features/drafts/api/attachment-download-limit.ts';
import { decodeFileBinding } from '#src/features/drafts/api/attachment-file-binding.ts';
import { attachmentHttpFailure } from '#src/features/drafts/api/attachment-http-failure.ts';
import { requireAttachmentUrl } from '#src/features/drafts/api/attachment-url-guard.ts';
import { normalizeImage } from '#src/features/drafts/api/upload-normalization.ts';
import { requestWebImage } from '#src/features/drafts/api/web-image-redirects.ts';
import { type ImageSource, isWebImage } from '#src/features/drafts/model/attachment-request.ts';
import { Attachments, type ChatImages } from '#src/features/drafts/model/chat-images.ts';
import { checkDownload, readDownload } from '#src/shared/api/bounded-download.ts';
import { isRedirectStatus, isSuccessfulStatus } from '#src/shared/api/http-status.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { outboundClient } from '#src/shared/api/outbound-http-client.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { AttachmentError } from '#src/shared/model/attachment-failures.ts';
import type { AttachmentFileInput } from '#src/shared/model/images.ts';

/**
 * Longest time an attachment download may take before it counts as failed.
 */
const DOWNLOAD_TIMEOUT = Duration.seconds(20);

/**
 * An image host's HTTP client: transport failures become download failures, and any status the given test refuses
 * fails with an attachment HTTP diagnostic before the body is read.
 */
const imageHostClient = (client: HttpClient.HttpClient, isAnswered: Predicate.Predicate<number>) => {
  return outboundClient(client).pipe(
    HttpClient.transformResponse(Effect.mapError(downloadFailed)),
    HttpClient.filterOrFail((response) => {
      return isAnswered(response.status);
    }, attachmentHttpFailure),
  );
};

/**
 * Whether a web image host answered with the image or a redirect toward it, which the download vets and follows.
 */
const isSuccessOrRedirect: Predicate.Predicate<number> = Predicate.or(isSuccessfulStatus, isRedirectStatus);

/**
 * Downloads the images ChatGPT hands to Studio, native chat attachments and public web images, validates them as
 * complete images of any format the codec library reads and normalizes them to upright JPEGs.
 */
export class ChatImageSource implements ChatImages {
  /**
   * The attachment source on the application's HTTP client and codec permit.
   */
  static readonly layerNoDeps = Layer.effect(
    Attachments,
    Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;
      const codecPermit = yield* CodecPermit;

      return new ChatImageSource(httpClient, codecPermit);
    }),
  );

  readonly client: HttpClient.HttpClient.With<AttachmentError, Scope.Scope>;

  /**
   * Requests a file the draft card uploaded from a trusted host. The file arrives unparsed from the tool call, so it is
   * decoded here, where its precise diagnostics belong.
   */
  readonly requestChatFile = Effect.fnUntraced(
    {
      self: this,
    },
    function* (file: AttachmentFileInput) {
      const url = yield* domain(() => {
        return Result.flatMap(decodeFileBinding(file), requireAttachmentUrl);
      });

      return yield* this.client.get(url);
    },
  );

  readonly webClient: HttpClient.HttpClient.With<AttachmentError, Scope.Scope>;

  /**
   * Requests an image from where it comes from: a public web image URL or a file the draft card uploaded.
   */
  readonly requestImage = Effect.fnUntraced(
    {
      self: this,
    },
    function* (source: ImageSource) {
      if (isWebImage(source)) {
        return yield* requestWebImage(this.webClient, source.imageUrl);
      }

      return yield* this.requestChatFile(source.file);
    },
  );

  /**
   * Downloads an image from a file the draft card uploaded or a public web image URL within the size limit and timeout.
   */
  readonly fetchImage = Effect.fn('ChatImageSource.fetchImage')(
    {
      self: this,
    },
    function* (source: ImageSource) {
      const response = yield* this.requestImage(source);
      yield* checkDownload(response, ATTACHMENT_LIMIT);

      return yield* readDownload(response, ATTACHMENT_LIMIT);
    },
    // The scope releases the response stream even when a check fails before the body is read.
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: DOWNLOAD_TIMEOUT,
      orElse: flow(downloadFailed, Effect.fail),
    }),
  );

  readonly permit: CodecPermit['Service'];

  /**
   * Downloads an image, verifies the bytes decode as a valid image and returns its first frame normalized to an
   * upright JPEG. The normalization runs after the download's timeout, under the codec permit's own bounded wait.
   */
  readonly download = Effect.fn('ChatImageSource.download')(
    {
      self: this,
    },
    function* (source: ImageSource) {
      const data = yield* this.fetchImage(source);

      return yield* normalizeImage(data, this.permit);
    },
  );

  /**
   * Uses the given HTTP client, which tests back with a stub, and normalizes under the given codec permit.
   */
  constructor(client: HttpClient.HttpClient, permit: CodecPermit['Service']) {
    this.client = imageHostClient(client, isSuccessfulStatus);
    this.permit = permit;
    this.webClient = imageHostClient(client, isSuccessOrRedirect);
  }
}
