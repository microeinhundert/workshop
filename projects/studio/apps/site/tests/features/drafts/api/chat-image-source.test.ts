import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { createRequests, type FetchStub, firstRequest, respondWith, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Array, ByteSize, Effect, MutableRef, Record, Tuple } from 'effect';

import { AttachmentError, AttachmentFormatUnsupported, AttachmentHttpFailure, AttachmentUrlRejected } from '#src/shared/model/attachment-failures.ts';
import type { AttachmentFileInput } from '#src/shared/model/images.ts';
import { chatImageSourceOver } from '#tests/helpers/chat-image-source.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { dimensionsOf } from '#tests/helpers/image-inspection.ts';

/**
 * Signed download URL on a regional Azure Blob file host.
 */
const REGIONAL_PHOTO_URL = 'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private';

/**
 * Largest attachment the source accepts, in bytes.
 */
const UPLOAD_LIMIT = ByteSize.toNumberUnsafe(ByteSize.mebibytes(9));

/**
 * Plain PNG file response.
 */
const pngFile = () => {
  return new Response(png());
};

/**
 * Downloads the default uploaded file through the given `fetch` stub, or another binding of it when given.
 */
const downloadWith = Effect.fnUntraced(function* (fetch: FetchStub, file: AttachmentFileInput = imageFile()) {
  const source = yield* chatImageSourceOver(fetch.run);

  return yield* source.download({
    file,
  });
});

/**
 * Downloads the default uploaded file from a different URL through the given `fetch` stub.
 */
const downloadFrom = (fetch: FetchStub, url: string) => {
  return downloadWith(fetch, {
    ...imageFile(),
    downloadUrl: url,
  });
};

/**
 * Response whose body streams the given chunks and counts its cancellations.
 */
const streamedFile = (chunks: readonly Uint8Array[], cancelled: MutableRef.MutableRef<number> = MutableRef.make(0)) => {
  return () => {
    return new Response(
      new ReadableStream<Uint8Array>({
        cancel: () => {
          MutableRef.increment(cancelled);
        },
        start: (controller) => {
          Array.forEach(chunks, (chunk) => {
            controller.enqueue(chunk);
          });
        },
      }),
    );
  };
};

/**
 * Network stub that fails with a private transport detail; `fetch` rejects instead of answering.
 */
const failingNetwork = () => {
  return scriptedFetch(() => {
    return Promise.reject(new TypeError('private network detail'));
  });
};

describe('Chat image source', () => {
  it.effect('rejects a refused URL before making a network request', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(pngFile);

      const failure = yield* Effect.flip(downloadFrom(fetch, 'https://untrusted.test/image.png'));

      assert.instanceOf(failure, AttachmentError);
      deepStrictEqual(
        failure.reason,
        AttachmentUrlRejected.make({
          host: 'untrusted.test',
          rejection: 'untrusted_host',
        }),
      );
      assert.lengthOf(createRequests(fetch)(''), 0);
    });
  });

  it.effect.each(
    Tuple.make(
      {
        missing: 'fileId',
      },
      {
        missing: 'downloadUrl',
      },
    ),
  )('requires the uploaded file’s $missing', ({ missing }) => {
    return Effect.gen(function* () {
      const file = Record.remove(imageFile(), missing);

      const failure = yield* Effect.flip(downloadWith(respondWith(pngFile), file));

      assert.match(failure.message, /did not send a usable uploaded file/u);
    });
  });

  it.effect('uses manual redirects when fetching a chat file', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(pngFile);

      yield* downloadWith(fetch);

      assert.strictEqual(firstRequest(fetch).init?.redirect, 'manual');
    });
  });

  it.effect('does not forward application credentials to the file host', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(pngFile);

      yield* downloadWith(fetch);

      assert.deepStrictEqual(Array.fromIterable(new Headers(firstRequest(fetch).init?.headers).keys()), []);
    });
  });

  it.effect('accepts PNG content when the MIME header is generic', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(png(), {
          headers: {
            'content-type': 'application/octet-stream',
          },
        });
      });

      const download = yield* downloadWith(fetch);

      assert.strictEqual(download.mime, 'image/jpeg');
    });
  });

  it.effect('reports an upstream HTTP failure with its status', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(null, {
          status: 403,
        });
      });

      const failure = yield* Effect.flip(downloadWith(fetch));

      assert.instanceOf(failure, AttachmentError);
      deepStrictEqual(
        failure.reason,
        AttachmentHttpFailure.make({
          isRetryable: true,
          status: 403,
        }),
      );
    });
  });

  it.effect('does not follow a redirect to another host', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(null, {
          headers: {
            location: 'https://untrusted.example',
          },
          status: 302,
        });
      });

      yield* Effect.flip(downloadWith(fetch));

      assert.lengthOf(createRequests(fetch)(''), 1);
    });
  });

  it.effect('hides internal network errors behind the retry message', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadWith(failingNetwork()));

      assert.strictEqual(failure.message, 'Could not download the image. Retry the same image; keep the existing draft.');
    });
  });

  it.effect('rejects HTML as an unsupported format even when the server claims it is PNG', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response('<html>Not an image</html>', {
          headers: {
            'content-type': 'image/png',
          },
        });
      });

      const failure = yield* Effect.flip(downloadWith(fetch));

      assert.instanceOf(failure, AttachmentError);
      // The decoder's own error is the failure's cause, which the case does not pin.
      deepStrictEqual([failure.message, failure.reason], ["Studio can't read this image format. Attach a JPEG, PNG, HEIC, WebP, AVIF, GIF or TIFF image, or convert it to JPEG first.", AttachmentFormatUnsupported.make()]);
    });
  });

  it.effect('rejects a file whose declared size exceeds the upload limit', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(png(), {
          headers: {
            'content-length': `${ByteSize.toNumberUnsafe(ByteSize.mebibytes(10))}`,
          },
        });
      });

      const failure = yield* Effect.flip(downloadWith(fetch));

      assert.match(failure.message, /9 MiB/u);
    });
  });

  it.effect('rejects an oversized stream without a content-length header', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(streamedFile([new Uint8Array(UPLOAD_LIMIT), new Uint8Array(1)]));

      const failure = yield* Effect.flip(downloadWith(fetch));

      assert.match(failure.message, /9 MiB/u);
    });
  });

  it.effect('cancels an oversized download stream', () => {
    return Effect.gen(function* () {
      const cancelled = MutableRef.make(0);
      const fetch = respondWith(streamedFile([new Uint8Array(UPLOAD_LIMIT + 1)], cancelled));

      yield* Effect.flip(downloadWith(fetch));

      assert.strictEqual(MutableRef.get(cancelled), 1);
    });
  });

  it.effect('downloads the image from the exact observed Azure Blob host', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(png());
      });

      const download = yield* downloadFrom(fetch, REGIONAL_PHOTO_URL);

      assert.deepStrictEqual(dimensionsOf(download.data), [512, 384]);
    });
  });

  it.effect('preserves the temporary download signature in the Azure Blob request', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(pngFile);

      yield* downloadFrom(fetch, REGIONAL_PHOTO_URL);

      assert.strictEqual(firstRequest(fetch).url, REGIONAL_PHOTO_URL);
    });
  });

  it.effect('identifies an invalid uploaded file binding as an attachment failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadWith(respondWith(pngFile), {}));

      assert.instanceOf(failure, AttachmentError);
    });
  });
});
