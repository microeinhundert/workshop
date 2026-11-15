import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ChatImageSource } from '../worker/adapters/outbound/chat-image-source.js';
import { imageFile, png } from './helpers/images.mjs';

describe('Chat image downloads', () => {
  for (const [name, url] of [
    ['plain HTTP', 'http://files.oaiusercontent.com/image'],
    ['a loopback address', 'https://127.0.0.1/image'],
    ['a deceptive host suffix', 'https://files.oaiusercontent.com.evil.test/image'],
    ['embedded credentials', 'https://user:pass@files.oaiusercontent.com/image'],
    ['a nonstandard port', 'https://files.oaiusercontent.com:444/image'],
    ['a local file URL', 'file:///tmp/photo.png'],
  ]) {
    it(`rejects ${name} before making a network request`, async (t) => {
      const fetch = t.mock.fn();
      const source = new ChatImageSource(fetch);
      await assert.rejects(
        source.download({ ...imageFile(), download_url: url }),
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
        new ChatImageSource(t.mock.fn()).download(file),
        /file input/,
      );
    });
  }

  it('uses manual redirects when fetching a chat file', async (t) => {
    const fetch = t.mock.fn(async () => new Response(png()));
    await new ChatImageSource(fetch).download(imageFile());
    assert.equal(fetch.mock.calls[0].arguments[1].redirect, 'manual');
  });

  it('does not forward application credentials to the file host', async (t) => {
    const fetch = t.mock.fn(async () => new Response(png()));
    await new ChatImageSource(fetch).download(imageFile());
    assert.equal(fetch.mock.calls[0].arguments[1].headers, undefined);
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
    assert.equal((await source.download(imageFile())).mime, 'image/png');
  });

  for (const status of [302, 403, 404, 429]) {
    it(`returns a retryable message for HTTP ${status}`, async (t) => {
      const source = new ChatImageSource(
        t.mock.fn(async () => new Response(null, { status })),
      );
      await assert.rejects(source.download(imageFile()), /Attach the photo again/);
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
    await assert.rejects(new ChatImageSource(fetch).download(imageFile()));
    assert.equal(fetch.mock.callCount(), 1);
  });

  it('hides internal network errors behind the retry message', async (t) => {
    const source = new ChatImageSource(
      t.mock.fn(async () => {
        throw new TypeError('private network detail');
      }),
    );
    await assert.rejects(source.download(imageFile()), {
      message:
        'The chat image download expired or failed. Attach the photo again and retry on the same draft.',
    });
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
    await assert.rejects(source.download(imageFile()), /JPEG or PNG/);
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
    await assert.rejects(source.download(imageFile()), /9 MiB/);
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
    await assert.rejects(source.download(imageFile()), /9 MiB/);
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
    await assert.rejects(source.download(imageFile()));
    assert.equal(cancel.mock.callCount(), 1);
  });
});
