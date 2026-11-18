import { describe, expect, it, vi } from 'vite-plus/test';

import { ChatImageSource } from '@/features/drafts/api/chat-image-source';

import { run } from './helpers/effects.ts';
import { imageFile, png } from './helpers/images.ts';

type FetchImplementation = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const REGIONAL_PHOTO_URL = 'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private';

/** Replaces the global fetch the default chat image source uses; without an implementation it returns nothing. */
const stubFetch = (implementation?: FetchImplementation) => {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(
    implementation ??
      (async () => {
        return await Promise.resolve(undefined as unknown as Response);
      }),
  );
};

const respondWith = (response: () => Response) => {
  return stubFetch(async () => {
    return await Promise.resolve(response());
  });
};

const urlOf = (input: RequestInfo | URL | undefined) => {
  if (input instanceof Request) {
    return input.url;
  }
  return input?.toString();
};

const oversizedStream = (start: (controller: ReadableStreamDefaultController<Uint8Array>) => void, cancel?: () => void) => {
  return new ReadableStream<Uint8Array>({ cancel, start });
};

describe('Chat image downloads', () => {
  it.each([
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
  ])('rejects %s before making a network request', async (_name, url) => {
    const fetch = stubFetch();
    const source = new ChatImageSource();
    await expect(run(source.download({ ...imageFile(), download_url: url }))).rejects.toThrow(/ChatGPT file/u);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['file_id', 'download_url'])('requires the native file’s %s', async (missing) => {
    stubFetch();
    const file = Object.fromEntries(
      Object.entries(imageFile()).filter(([key]) => {
        return key !== missing;
      }),
    );
    await expect(run(new ChatImageSource().download(file))).rejects.toThrow(/file input/u);
  });

  it('uses manual redirects when fetching a chat file', async () => {
    const fetch = respondWith(() => {
      return new Response(png());
    });
    await run(new ChatImageSource().download(imageFile()));
    expect(fetch.mock.calls[0]?.[1]?.redirect).toBe('manual');
  });

  it('does not forward application credentials to the file host', async () => {
    const fetch = respondWith(() => {
      return new Response(png());
    });
    await run(new ChatImageSource().download(imageFile()));
    expect([...new Headers(fetch.mock.calls[0]?.[1]?.headers).keys()]).toStrictEqual([]);
  });

  it('detects PNG content when the MIME header is generic', async () => {
    respondWith(() => {
      return new Response(png(), {
        headers: { 'content-type': 'application/octet-stream' },
      });
    });
    const source = new ChatImageSource();
    expect((await run(source.download(imageFile()))).mime).toBe('image/png');
  });

  it.each([302, 403, 404, 429])('identifies the upstream HTTP %s failure', async (status) => {
    respondWith(() => {
      return new Response(null, { status });
    });
    const source = new ChatImageSource();
    await expect(run(source.download(imageFile()))).rejects.toMatchObject({
      code: 'ATTACHMENT_HTTP_ERROR',
      httpStatus: status,
    });
  });

  it('does not follow a redirect to another host', async () => {
    const fetch = respondWith(() => {
      return new Response(null, {
        headers: { location: 'https://untrusted.example' },
        status: 302,
      });
    });
    await expect(run(new ChatImageSource().download(imageFile()))).rejects.toBeInstanceOf(Error);
    // oxlint-disable-next-line vitest/prefer-called-once -- conflicts with the enabled vitest/prefer-called-times rule
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('hides internal network errors behind the retry message', async () => {
    stubFetch(async () => {
      await Promise.resolve();
      throw new TypeError('private network detail');
    });
    const source = new ChatImageSource();
    await expect(run(source.download(imageFile()))).rejects.toMatchObject({
      message: 'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.',
    });
  });

  it('marks a rejected URL as requiring a configuration fix', async () => {
    stubFetch();
    const source = new ChatImageSource();
    await expect(
      run(
        source.download({
          ...imageFile(),
          download_url: 'https://untrusted.test/image.png',
        }),
      ),
    ).rejects.toMatchObject({
      code: 'ATTACHMENT_URL_UNSUPPORTED',
      retryable: false,
    });
  });

  it('rejects HTML even when the server claims it is PNG', async () => {
    respondWith(() => {
      return new Response('<html>Not an image</html>', {
        headers: { 'content-type': 'image/png' },
      });
    });
    const source = new ChatImageSource();
    await expect(run(source.download(imageFile()))).rejects.toThrow(/JPEG or PNG/u);
  });

  it('rejects a file whose declared size exceeds the upload limit', async () => {
    respondWith(() => {
      return new Response(png(), {
        headers: { 'content-length': String(10 * 1024 * 1024) },
      });
    });
    const source = new ChatImageSource();
    await expect(run(source.download(imageFile()))).rejects.toThrow(/9 MiB/u);
  });

  it('rejects an oversized stream without a content-length header', async () => {
    respondWith(() => {
      return new Response(
        oversizedStream((controller) => {
          controller.enqueue(new Uint8Array(9 * 1024 * 1024));
          controller.enqueue(new Uint8Array(1));
        }),
      );
    });
    const source = new ChatImageSource();
    await expect(run(source.download(imageFile()))).rejects.toThrow(/9 MiB/u);
  });

  it('cancels an oversized download stream', async () => {
    const cancel = vi.fn<() => void>();
    respondWith(() => {
      return new Response(
        oversizedStream((controller) => {
          controller.enqueue(new Uint8Array(9 * 1024 * 1024 + 1));
        }, cancel),
      );
    });
    const source = new ChatImageSource();
    await expect(run(source.download(imageFile()))).rejects.toBeInstanceOf(Error);
    // oxlint-disable-next-line vitest/prefer-called-once -- conflicts with the enabled vitest/prefer-called-times rule
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe('Azure Blob attachment hosts', () => {
  it('downloads image bytes from the exact observed host', async () => {
    const bytes = png();
    respondWith(() => {
      return new Response(bytes);
    });
    const image = await run(
      new ChatImageSource().download({
        ...imageFile(),
        download_url: REGIONAL_PHOTO_URL,
      }),
    );
    expect(image.data).toStrictEqual(bytes);
  });

  it('preserves the temporary download signature in the actual request', async () => {
    const fetch = respondWith(() => {
      return new Response(png());
    });
    await run(new ChatImageSource().download({ ...imageFile(), download_url: REGIONAL_PHOTO_URL }));
    expect(urlOf(fetch.mock.calls[0]?.[0])).toBe(REGIONAL_PHOTO_URL);
  });
});

describe('Azure Blob regional compatibility', () => {
  it.each(['oaisdmntprcentralus.blob.core.windows.net', 'another-account.blob.core.windows.net', 'nested.account.blob.core.windows.net'])('accepts %s', async (host) => {
    respondWith(() => {
      return new Response(png());
    });
    const source = new ChatImageSource();
    const image = await run(
      source.download({
        ...imageFile(),
        download_url: `https://${host}/photo?sig=test`,
      }),
    );
    expect(image.mime).toBe('image/png');
  });
});
