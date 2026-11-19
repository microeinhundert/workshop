import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertMatch, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Effect, Function, Record } from 'effect';
import { vi } from 'vite-plus/test';

import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { AttachmentError, AttachmentHttpFailure, AttachmentUrlRejected } from '@/shared/model/errors';

import { stubClient } from './helpers/http-client.ts';
import { imageFile, png } from './helpers/images.ts';
import { respondWith } from './helpers/provider.ts';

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
  it.effect.each<readonly [string, string]>([
    ['plain HTTP', 'http://files.oaiusercontent.com/image'],
    ['a loopback address', 'https://127.0.0.1/image'],
    ['a deceptive host suffix', 'https://files.oaiusercontent.com.evil.test/image'],
    ['embedded credentials', 'https://user:pass@files.oaiusercontent.com/image'],
    ['a nonstandard port', 'https://files.oaiusercontent.com:444/image'],
    ['a local file URL', 'file:///tmp/photo.png'],
    ['the bare Azure Blob domain', 'https://blob.core.windows.net/photo'],
    ['a deceptive Azure prefix', 'https://evilblob.core.windows.net/photo'],
    ['a deceptive Azure host suffix', 'https://oaisdmntprdenmarkeast.blob.core.windows.net.evil.test/photo'],
    ['plain HTTP on the regional file host', 'http://oaisdmntprdenmarkeast.blob.core.windows.net/photo'],
    ['credentials on the regional file host', 'https://user:pass@oaisdmntprdenmarkeast.blob.core.windows.net/photo'],
    ['a nonstandard port on the regional file host', 'https://oaisdmntprdenmarkeast.blob.core.windows.net:444/photo'],
  ])('rejects %s before making a network request', ([, url]) => {
    const fetch = vi.fn<typeof globalThis.fetch>();

    return Effect.gen(function* () {
      assertMatch((yield* Effect.flip(downloadFrom(new ChatImageSource(stubClient(fetch)), url))).message, /ChatGPT file/u);
      strictEqual(fetch.mock.calls.length, 0);
    });
  });

  it.effect.each(['file_id', 'download_url'] as const)('requires the native file’s %s', (missing) => {
    const file = Record.remove(imageFile(), missing);

    return Effect.gen(function* () {
      assertMatch((yield* Effect.flip(new ChatImageSource(stubClient(vi.fn<typeof fetch>())).download(file))).message, /file input/u);
    });
  });

  it.effect('uses manual redirects when fetching a chat file', () => {
    const fetch = respondWith(pngFile);

    return Effect.gen(function* () {
      yield* new ChatImageSource(stubClient(fetch)).download(imageFile());
      strictEqual(fetch.mock.lastCall?.[1]?.redirect, 'manual');
    });
  });

  it.effect('does not forward application credentials to the file host', () => {
    const fetch = respondWith(pngFile);

    return Effect.gen(function* () {
      yield* new ChatImageSource(stubClient(fetch)).download(imageFile());
      deepStrictEqual(Array.fromIterable(new Headers(fetch.mock.lastCall?.[1]?.headers).keys()), []);
    });
  });

  it.effect('detects PNG content when the MIME header is generic', () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(png(), { headers: { 'content-type': 'application/octet-stream' } }));

    return Effect.gen(function* () {
      strictEqual((yield* new ChatImageSource(stubClient(fetch)).download(imageFile())).mime, 'image/png');
    });
  });

  it.effect.each([302, 403, 404, 429])('identifies the upstream HTTP %s failure', (status) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status }));

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new ChatImageSource(stubClient(fetch)).download(imageFile()));
      assertInstanceOf(failure, AttachmentError);
      deepStrictEqual(failure.reason, AttachmentHttpFailure.make({ isRetryable: status !== 302, status }));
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

  it.effect('marks a rejected URL as requiring a configuration fix', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadFrom(new ChatImageSource(stubClient(vi.fn<typeof fetch>())), 'https://untrusted.test/image.png'));
      assertInstanceOf(failure, AttachmentError);
      deepStrictEqual(failure.reason, AttachmentUrlRejected.make({ host: 'untrusted.test', rejection: 'untrusted_host' }));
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
      const [input] = yield* Effect.fromOption(Array.head(fetch.mock.calls));
      strictEqual(new Request(input).url, REGIONAL_PHOTO_URL);
    });
  });
});

describe('Azure Blob regional compatibility', () => {
  it.effect.each(['oaisdmntprcentralus.blob.core.windows.net', 'another-account.blob.core.windows.net', 'nested.account.blob.core.windows.net'])('accepts %s', (host) => {
    return Effect.gen(function* () {
      strictEqual((yield* downloadFrom(new ChatImageSource(stubClient(respondWith(pngFile))), `https://${host}/photo?sig=test`)).mime, 'image/png');
    });
  });
});
