import { Effect, Option } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { requireAttachmentUrl, requireAttachmentResponse, requireAttachmentSize, requireAttachmentMime, downloadFailed } from '@/features/drafts/api/attachment-guards';
import { validateUpload } from '@/features/drafts/api/upload-validation';
import { readBounded } from '@/shared/api/byte-stream';
import { execute, type Fetcher } from '@/shared/api/http-client';
import { domain } from '@/shared/lib/effects';
import type { ChatImages } from '@/shared/model/ports';
export type { Fetcher } from '@/shared/api/http-client';
export class ChatImageSource implements ChatImages {
  readonly fetcher: Fetcher;
  constructor(fetcher: Fetcher = (url, options) => fetch(url, options)) {
    this.fetcher = fetcher;
  }
  download(file: unknown) {
    const self = this;
    return Effect.scoped(
      Effect.gen(function* () {
        const url = yield* domain(() => requireAttachmentUrl(file));
        const response = yield* execute(HttpClientRequest.get(url), self.fetcher).pipe(Effect.mapError(downloadFailed));
        yield* domain(() => requireAttachmentResponse(response));
        const native = HttpClientResponse.toWeb(response);
        if (Option.isSome(native) && !native.value.body) return yield* Effect.fail(downloadFailed());
        const data = yield* readBounded(response.stream, requireAttachmentSize, downloadFailed);
        const mime = yield* domain(() => requireAttachmentMime(data));
        yield* validateUpload(data, mime);
        return { mime, data };
      }),
    ).pipe(
      Effect.timeoutOrElse({
        duration: '20 seconds',
        orElse: () => Effect.fail(downloadFailed()),
      }),
    );
  }
}
