import { Effect, flow, Layer, Result, type Scope } from 'effect';
import { HttpClient } from 'effect/http';

import { ATTACHMENT_LIMIT, downloadFailed } from '#src/features/drafts/api/attachment-download-limit.ts';
import { decodeFileBinding } from '#src/features/drafts/api/attachment-file-binding.ts';
import { attachmentHttpFailure } from '#src/features/drafts/api/attachment-http-failure.ts';
import { requireAttachmentMime } from '#src/features/drafts/api/attachment-mime-guard.ts';
import { requireAttachmentUrl } from '#src/features/drafts/api/attachment-url-guard.ts';
import { normalizeImage } from '#src/features/drafts/api/upload-normalization.ts';
import { Attachments, type ChatImages } from '#src/features/drafts/model/chat-images.ts';
import { checkDownload, readDownload } from '#src/shared/api/bounded-download.ts';
import { isSuccessfulStatus } from '#src/shared/api/http-status.ts';
import { outboundClient } from '#src/shared/api/outbound-http-client.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { AttachmentError } from '#src/shared/model/attachment-errors.ts';
import type { AttachmentFileInput } from '#src/shared/model/images.ts';

/**
 * Longest time an attachment download may take before it counts as failed.
 */
const DOWNLOAD_TIMEOUT = '20 seconds';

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
 * Downloads ChatGPT attachments, validates them as complete JPEG or PNG images and normalizes them to upright JPEGs.
 */
export class ChatImageSource implements ChatImages {
  /**
   * The attachment source on the application's HTTP client.
   */
  static readonly layerNoDeps = Layer.effect(
    Attachments,
    HttpClient.HttpClient.useSync((client) => {
      return new ChatImageSource(client);
    }),
  );

  readonly client: HttpClient.HttpClient.With<AttachmentError, Scope.Scope>;

  /**
   * Downloads a native file input from a trusted host within the size limit and timeout. The file input arrives
   * unparsed from the tool call, so it is decoded here, where its precise diagnostics belong.
   */
  readonly fetchImage = Effect.fn('ChatImageSource.fetchImage')(
    {
      self: this,
    },
    function* (file: AttachmentFileInput) {
      const url = yield* domain(() => {
        return Result.flatMap(decodeFileBinding(file), requireAttachmentUrl);
      });

      const response = yield* this.client.get(url);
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

  /**
   * Downloads a native file input, verifies the bytes decode as a valid JPEG or PNG and returns them normalized to an
   * upright JPEG. The normalization runs after the download's timeout, under the codec permit's own bounded wait.
   */
  readonly download = Effect.fn('ChatImageSource.download')(
    {
      self: this,
    },
    function* (file: AttachmentFileInput) {
      const data = yield* this.fetchImage(file);

      const mime = yield* domain(() => {
        return requireAttachmentMime(data);
      });

      return yield* normalizeImage(data, mime);
    },
  );

  /**
   * Uses the given HTTP client, which tests back with a stub.
   */
  constructor(client: HttpClient.HttpClient) {
    this.client = attachmentClient(client);
  }
}
