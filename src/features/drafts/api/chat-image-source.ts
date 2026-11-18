import { Effect, Option } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { downloadFailed, requireAttachmentMime, requireAttachmentResponse, requireAttachmentSize, requireAttachmentUrl } from '@/features/drafts/api/attachment-guards';
import { validateUpload } from '@/features/drafts/api/upload-validation';
import { readBounded } from '@/shared/api/byte-stream';
import { execute } from '@/shared/api/http-client';
import { domain } from '@/shared/lib/effects';
import type { ChatImages } from '@/shared/model/ports';

export type { Fetcher } from '@/shared/api/http-client';

/**
 * Longest time an attachment download may take before it counts as failed.
 */
const DOWNLOAD_TIMEOUT = '20 seconds';

/**
 * Calls the global fetch through a wrapper, because the Workers runtime rejects a
 * detached reference to `fetch`.
 */
const globalFetch: typeof fetch = async (url, options) => {
  const response = await fetch(url, options);

  return response;
};

/**
 * Downloads ChatGPT attachments and validates them as complete JPEG or PNG images.
 */
export class ChatImageSource implements ChatImages {
  readonly fetcher: typeof fetch;

  /**
   * Uses the given fetch implementation, which tests replace with a stub.
   */
  constructor(fetcher: typeof fetch = globalFetch) {
    this.fetcher = fetcher;
  }

  /**
   * Downloads a native file input from a trusted host within the size limit and timeout
   * and verifies the bytes decode as a valid image.
   */
  download(file: unknown) {
    /**
     * The download itself, run in a scope so the response stream is released even when a
     * check fails before the body is read.
     */
    const transfer = Effect.gen({ self: this }, function* () {
      const url = yield* domain(() => {
        return requireAttachmentUrl(file);
      });

      const response = yield* execute(HttpClientRequest.get(url), this.fetcher).pipe(Effect.mapError(downloadFailed));
      yield* domain(() => {
        return requireAttachmentResponse(response);
      });
      const nativeResponse = HttpClientResponse.toWeb(response);

      if (Option.isSome(nativeResponse) && nativeResponse.value.body === null) {
        return yield* Effect.fail(downloadFailed());
      }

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
  }
}
