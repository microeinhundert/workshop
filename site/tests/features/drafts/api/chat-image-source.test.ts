import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertMatch, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Effect, Function, Record } from 'effect';
import { vi } from 'vite-plus/test';

import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { firstRequest, respondWith } from '#tests/helpers/fetch-stub.ts';
import { type Fetcher, stubClient } from '#tests/helpers/http-client-stub.ts';
import { png } from '#tests/helpers/png-images.ts';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { AttachmentError, AttachmentHttpFailure, AttachmentUrlRejected } from '@/shared/model/attachment-errors';

/**
 * Signed download URL on a regional Azure Blob file host.
 */
const REGIONAL_PHOTO_URL = 'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private';

/**
 * Largest attachment the source accepts, in bytes.
 */
const UPLOAD_LIMIT = 9 * 1024 * 1024;

/**
 * Plain PNG file response.
 */
const pngFile = () => {
  return new Response(png());
};

/**
 * Downloads the default native file from a different URL.
 */
const downloadFrom = (source: ChatImageSource, url: string) => {
  return source.download({ ...imageFile(), download_url: url });
};

/**
 * Response whose body streams the given chunks and reports cancellation.
 */
const streamedFile = (chunks: readonly Uint8Array[], cancel: () => void = Function.constVoid) => {
  return () => {
    return new Response(
      new ReadableStream<Uint8Array>({
        cancel,
        start: (controller) => {
          for (const chunk of chunks) {
            controller.enqueue(chunk);
          }
        },
      }),
    );
  };
};

/**
 * Network stub that fails with a private transport detail.
 */
const failingNetwork = () => {
  return vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError('private network detail'));
};

describe('Chat image downloads', () => {
  it.effect('rejects a refused URL before making a network request', () => {
    const fetch = vi.fn<typeof globalThis.fetch>();

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadFrom(new ChatImageSource(stubClient(fetch)), 'https://untrusted.test/image.png'));
      assertInstanceOf(failure, AttachmentError);
      deepStrictEqual([failure.reason, fetch.mock.calls.length], [AttachmentUrlRejected.make({ host: 'untrusted.test', rejection: 'untrusted_host' }), 0]);
    });
  });

  it.effect.each(['file_id', 'download_url'] as const)('requires the native file’s %s', (missing) => {
    const file = Record.remove(imageFile(), missing);

    return Effect.gen(function* () {
      assertMatch((yield* Effect.flip(new ChatImageSource(stubClient(vi.fn<Fetcher>())).download(file))).message, /file input/u);
    });
  });

  it.effect('uses manual redirects when fetching a chat file', () => {
    const fetch = respondWith(pngFile);

    return Effect.gen(function* () {
      yield* new ChatImageSource(stubClient(fetch)).download(imageFile());
      strictEqual(firstRequest(fetch).init?.redirect, 'manual');
    });
  });

  it.effect('does not forward application credentials to the file host', () => {
    const fetch = respondWith(pngFile);

    return Effect.gen(function* () {
      yield* new ChatImageSource(stubClient(fetch)).download(imageFile());
      deepStrictEqual(Array.fromIterable(new Headers(firstRequest(fetch).init?.headers).keys()), []);
    });
  });

  it.effect('detects PNG content when the MIME header is generic', () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(png(), { headers: { 'content-type': 'application/octet-stream' } }));

    return Effect.gen(function* () {
      strictEqual((yield* new ChatImageSource(stubClient(fetch)).download(imageFile())).mime, 'image/png');
    });
  });

  it.effect('reports an upstream HTTP failure with its status', () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 403 }));

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new ChatImageSource(stubClient(fetch)).download(imageFile()));
      assertInstanceOf(failure, AttachmentError);
      deepStrictEqual(failure.reason, AttachmentHttpFailure.make({ isRetryable: true, status: 403 }));
    });
  });

  it.effect('does not follow a redirect to another host', () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { headers: { location: 'https://untrusted.example' }, status: 302 }));

    return Effect.gen(function* () {
      yield* Effect.flip(new ChatImageSource(stubClient(fetch)).download(imageFile()));
      strictEqual(fetch.mock.calls.length, 1);
    });
  });

  it.effect('hides internal network errors behind the retry message', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new ChatImageSource(stubClient(failingNetwork())).download(imageFile()));
      strictEqual(failure.message, 'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.');
    });
  });

  it.effect('rejects HTML even when the server claims it is PNG', () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response('<html>Not an image</html>', { headers: { 'content-type': 'image/png' } }));

    return Effect.gen(function* () {
      assertMatch((yield* Effect.flip(new ChatImageSource(stubClient(fetch)).download(imageFile()))).message, /JPEG or PNG/u);
    });
  });

  it.effect('rejects a file whose declared size exceeds the upload limit', () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(png(), { headers: { 'content-length': `${10 * 1024 * 1024}` } }));

    return Effect.gen(function* () {
      assertMatch((yield* Effect.flip(new ChatImageSource(stubClient(fetch)).download(imageFile()))).message, /9 MiB/u);
    });
  });

  it.effect('rejects an oversized stream without a content-length header', () => {
    const fetch = respondWith(streamedFile([new Uint8Array(UPLOAD_LIMIT), new Uint8Array(1)]));

    return Effect.gen(function* () {
      assertMatch((yield* Effect.flip(new ChatImageSource(stubClient(fetch)).download(imageFile()))).message, /9 MiB/u);
    });
  });

  it.effect('cancels an oversized download stream', () => {
    const cancel = vi.fn<() => void>();
    const fetch = respondWith(streamedFile([new Uint8Array(UPLOAD_LIMIT + 1)], cancel));

    return Effect.gen(function* () {
      yield* Effect.flip(new ChatImageSource(stubClient(fetch)).download(imageFile()));
      strictEqual(cancel.mock.calls.length, 1);
    });
  });
});

describe('Azure Blob attachment hosts', () => {
  it.effect('downloads image bytes from the exact observed host', () => {
    const bytes = png();
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(bytes));

    return Effect.gen(function* () {
      deepStrictEqual((yield* downloadFrom(new ChatImageSource(stubClient(fetch)), REGIONAL_PHOTO_URL)).data, bytes);
    });
  });

  it.effect('preserves the temporary download signature in the actual request', () => {
    const fetch = respondWith(pngFile);

    return Effect.gen(function* () {
      yield* downloadFrom(new ChatImageSource(stubClient(fetch)), REGIONAL_PHOTO_URL);
      strictEqual(firstRequest(fetch).url, REGIONAL_PHOTO_URL);
    });
  });
});

describe('Native file bindings', () => {
  it.effect('identifies an invalid native file binding as an attachment failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new ChatImageSource(stubClient(vi.fn<Fetcher>())).download({}));
      assertInstanceOf(failure, AttachmentError);
    });
  });
});
