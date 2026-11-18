import { run } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ChatImageSource } from '../worker/adapters/outbound/chat-image-source.ts';
import { imageFile, png } from './helpers/images.mjs';

describe('Chat image downloads', () => {
  for (const [name, url] of [
    ['plain HTTP', 'http://files.oaiusercontent.com/image'],
    ['a loopback address', 'https://127.0.0.1/image'],
    ['a deceptive host suffix', 'https://files.oaiusercontent.com.evil.test/image'],
    ['embedded credentials', 'https://user:pass@files.oaiusercontent.com/image'],
    ['a nonstandard port', 'https://files.oaiusercontent.com:444/image'],
    ['a local file URL', 'file:///tmp/photo.png'],
    ['the bare Azure Blob domain', 'https://blob.core.windows.net/photo'],
    ['a deceptive Azure prefix', 'https://evilblob.core.windows.net/photo'],
    [
      'a deceptive Azure host suffix',
      'https://oaisdmntprdenmarkeast.blob.core.windows.net.evil.test/photo',
    ],
    [
      'plain HTTP on the regional file host',
      'http://oaisdmntprdenmarkeast.blob.core.windows.net/photo',
    ],
    [
      'credentials on the regional file host',
      'https://user:pass@oaisdmntprdenmarkeast.blob.core.windows.net/photo',
    ],
    [
      'a nonstandard port on the regional file host',
      'https://oaisdmntprdenmarkeast.blob.core.windows.net:444/photo',
    ],
  ]) {
    it(`rejects ${name} before making a network request`, async (t) => {
      const fetch = t.mock.fn();
      const source = new ChatImageSource(fetch);
      await assert.rejects(
        run(source.download({ ...imageFile(), download_url: url })),
        /ChatGPT file/,
      );
      assert.equal(fetch.mock.callCount(), 0);
    });
  }

  for (const missing of ['file_id', 'download_url']) {
    it(`requires the native file’s ${missing}`, async (t) => {
      const file = imageFile();
      delete file[missing];
      await assert.rejects(
        run(new ChatImageSource(t.mock.fn()).download(file)),
        /file input/,
      );
    });
  }

  it('uses manual redirects when fetching a chat file', async (t) => {
    const fetch = t.mock.fn(async () => new Response(png()));
    await run(new ChatImageSource(fetch).download(imageFile()));
    assert.equal(fetch.mock.calls[0].arguments[1].redirect, 'manual');
  });

  it('does not forward application credentials to the file host', async (t) => {
    const fetch = t.mock.fn(async () => new Response(png()));
    await run(new ChatImageSource(fetch).download(imageFile()));
    assert.deepEqual(Object.keys(fetch.mock.calls[0].arguments[1].headers || {}), []);
  });

  it('detects PNG content when the MIME header is generic', async (t) => {
    const source = new ChatImageSource(
      t.mock.fn(
        async () =>
          new Response(png(), {
            headers: { 'content-type': 'application/octet-stream' },
          }),
      ),
    );
    assert.equal((await run(source.download(imageFile()))).mime, 'image/png');
  });

  for (const status of [302, 403, 404, 429]) {
    it(`identifies the upstream HTTP ${status} failure`, async (t) => {
      const source = new ChatImageSource(
        t.mock.fn(async () => new Response(null, { status })),
      );
      await assert.rejects(run(source.download(imageFile())), {
        code: 'ATTACHMENT_HTTP_ERROR',
        httpStatus: status,
      });
    });
  }

  it('does not follow a redirect to another host', async (t) => {
    const fetch = t.mock.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://untrusted.example' },
        }),
    );
    await assert.rejects(run(new ChatImageSource(fetch).download(imageFile())));
    assert.equal(fetch.mock.callCount(), 1);
  });

  it('hides internal network errors behind the retry message', async (t) => {
    const source = new ChatImageSource(
      t.mock.fn(async () => {
        throw new TypeError('private network detail');
      }),
    );
    await assert.rejects(run(source.download(imageFile())), {
      message:
        'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.',
    });
  });

  it('marks a rejected URL as requiring a configuration fix', async (t) => {
    const source = new ChatImageSource(t.mock.fn());
    await assert.rejects(
      run(
        source.download({
          ...imageFile(),
          download_url: 'https://untrusted.test/image.png',
        }),
      ),
      {
        code: 'ATTACHMENT_URL_UNSUPPORTED',
        retryable: false,
      },
    );
  });

  it('rejects HTML even when the server claims it is PNG', async (t) => {
    const source = new ChatImageSource(
      t.mock.fn(
        async () =>
          new Response('<html>Not an image</html>', {
            headers: { 'content-type': 'image/png' },
          }),
      ),
    );
    await assert.rejects(run(source.download(imageFile())), /JPEG or PNG/);
  });

  it('rejects a file whose declared size exceeds the upload limit', async (t) => {
    const source = new ChatImageSource(
      t.mock.fn(
        async () =>
          new Response(png(), {
            headers: { 'content-length': String(10 * 1024 * 1024) },
          }),
      ),
    );
    await assert.rejects(run(source.download(imageFile())), /9 MiB/);
  });

  it('rejects an oversized stream without a content-length header', async (t) => {
    const source = new ChatImageSource(
      t.mock.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new Uint8Array(9 * 1024 * 1024));
                controller.enqueue(new Uint8Array(1));
              },
            }),
          ),
      ),
    );
    await assert.rejects(run(source.download(imageFile())), /9 MiB/);
  });

  it('cancels an oversized download stream', async (t) => {
    const cancel = t.mock.fn();
    const source = new ChatImageSource(
      t.mock.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new Uint8Array(9 * 1024 * 1024 + 1));
              },
              cancel,
            }),
          ),
      ),
    );
    await assert.rejects(run(source.download(imageFile())));
    assert.equal(cancel.mock.callCount(), 1);
  });
});

describe('Azure Blob attachment hosts', () => {
  it('downloads image bytes from the exact observed host', async (t) => {
    const bytes = png();
    const fetch = t.mock.fn(async () => new Response(bytes));
    const image = await run(
      new ChatImageSource(fetch).download({
        ...imageFile(),
        download_url:
          'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private',
      }),
    );
    assert.deepEqual(image.data, bytes);
  });

  it('preserves the temporary download signature in the actual request', async (t) => {
    const fetch = t.mock.fn(async () => new Response(png()));
    const download_url =
      'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private';
    await run(new ChatImageSource(fetch).download({ ...imageFile(), download_url }));
    assert.equal(String(fetch.mock.calls[0].arguments[0]), download_url);
  });
});

describe('Azure Blob regional compatibility', () => {
  for (const host of [
    'oaisdmntprcentralus.blob.core.windows.net',
    'another-account.blob.core.windows.net',
    'nested.account.blob.core.windows.net',
  ]) {
    it(`accepts ${host}`, async (t) => {
      const source = new ChatImageSource(t.mock.fn(async () => new Response(png())));
      assert.equal(
        (
          await run(
            source.download({
              ...imageFile(),
              download_url: `https://${host}/photo?sig=test`,
            }),
          )
        ).mime,
        'image/png',
      );
    });
  }
});
