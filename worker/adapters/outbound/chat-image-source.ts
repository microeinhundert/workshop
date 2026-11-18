import { validateUpload } from './upload-validation.ts';
import { Effect, Option } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';
import {
  requireAttachmentUrl,
  requireAttachmentResponse,
  requireAttachmentSize,
  requireAttachmentMime,
  downloadFailed,
} from './attachment-guards.ts';
import { domain } from '../../application/effects.ts';
import type { ChatImages } from '../../application/ports.ts';
import { readBounded } from './byte-stream.ts';
import { execute, type Fetcher } from './http-client.ts';
export type { Fetcher } from './http-client.ts';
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
        const response = yield* execute(HttpClientRequest.get(url), self.fetcher).pipe(
          Effect.mapError(downloadFailed),
        );
        yield* domain(() => requireAttachmentResponse(response));
        const native = HttpClientResponse.toWeb(response);
        if (Option.isSome(native) && !native.value.body)
          return yield* Effect.fail(downloadFailed());
        const data = yield* readBounded(
          response.stream,
          requireAttachmentSize,
          downloadFailed,
        );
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
