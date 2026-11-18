import { Effect, Layer, Result, type Scope } from 'effect';
import { HttpClient, HttpIncomingMessage } from 'effect/http';

import {
  AttachmentHeaders,
  attachmentHttpFailure,
  decodeFileBinding,
  downloadFailed,
  isSuccessfulStatus,
  requireAttachmentBody,
  requireAttachmentMime,
  requireAttachmentSize,
  requireAttachmentUrl,
  requireDeclaredAttachmentSize,
} from '@/features/drafts/api/attachment-guards';
import { validateUpload } from '@/features/drafts/api/upload-validation';
import { readBounded } from '@/shared/api/byte-stream';
import { outboundClient } from '@/shared/api/http-client';
import { domain } from '@/shared/lib/effects';
import type { AttachmentError } from '@/shared/model/errors';
import { Attachments, type ChatImages } from '@/shared/model/ports';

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
 * Downloads ChatGPT attachments and validates them as complete JPEG or PNG images.
 */
export class ChatImageSource implements ChatImages {
  /**
   * The attachment source on the application's HTTP client.
   */
  static readonly layer = Layer.effect(
    Attachments,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;

      return new ChatImageSource(client);
    }),
  );

  readonly client: HttpClient.HttpClient.With<AttachmentError, Scope.Scope>;

  /**
   * Uses the given HTTP client, which tests back with a stub.
   */
  constructor(client: HttpClient.HttpClient) {
    this.client = attachmentClient(client);
  }

  /**
   * Downloads a native file input from a trusted host within the size limit and timeout
   * and verifies the bytes decode as a valid image. The file input arrives unparsed from
   * the tool call, so it is decoded here, where its precise diagnostics belong.
   */
  readonly download: ChatImages['download'] = (file) => {
    /**
     * The download itself, run in a scope so the response stream is released even when a
     * check fails before the body is read.
     */
    const transfer = Effect.gen({ self: this }, function* () {
      const url = yield* domain(() => {
        return Result.flatMap(decodeFileBinding(file), requireAttachmentUrl);
      });

      const response = yield* this.client.get(url);
      const headers = yield* HttpIncomingMessage.schemaHeaders(AttachmentHeaders)(response).pipe(Effect.mapError(downloadFailed));

      yield* domain(() => {
        return Result.andThen(requireDeclaredAttachmentSize(headers), requireAttachmentBody(response));
      });

      const data = yield* readBounded(response.stream, requireAttachmentSize, downloadFailed);

      const mime = yield* domain(() => {
        return requireAttachmentMime(data);
      });

      yield* validateUpload(data, mime);

      return { data, mime };
    });

    return Effect.scoped(transfer).pipe(
      Effect.timeoutOrElse({
        duration: DOWNLOAD_TIMEOUT,
        orElse: () => {
          return Effect.fail(downloadFailed());
        },
      }),
    );
  };
}
