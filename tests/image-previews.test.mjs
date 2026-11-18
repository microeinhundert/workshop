import { Effect } from 'effect';
import { run, value } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createImageLibrary } from 'purejsimage/browser';
import { pngCodec } from 'purejsimage/codecs/png';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { webpCodec } from 'purejsimage/codecs/webp';
import { ImagePreviewRenderer } from '../worker/adapters/outbound/image-preview-renderer.ts';
import { imageDimensions } from '../worker/domain/image.ts';
import { studio } from './helpers/studio.mjs';
import { png } from './helpers/images.mjs';

const codecs = createImageLibrary({ codecs: [pngCodec, jpegCodec, webpCodec] });
const url = (ref, query = '') => `/image/${ref.draft_id}/${ref.request_id}${query}`;
const previewPrefix = (ref) =>
  `users/alice/previews/${ref.draft_id}/${ref.request_id}/`;
const responseBytes = async (response) => new Uint8Array(await response.arrayBuffer());
const source = (data) => ({
  size: data.length,
  read: (offset, length) => Effect.succeed(data.subarray(offset, offset + length)),
});
async function completed(t, options = {}) {
  const renderer = new ImagePreviewRenderer();
  t.mock.method(renderer, 'render');
  t.mock.method(renderer, 'inspect');
  const f = studio(t, {
    result: png({ width: 1600, height: 1200, compression: 0 }),
    previewRenderer: renderer,
    ...options,
  });
  const { ref } = await f.completed();
  return { f, ref, renderer };
}

describe('Resized private image previews', () => {
  it('serves a genuinely resized gallery thumbnail', async (t) => {
    const { f, ref } = await completed(t);
    const response = await f.request(url(ref, '?view=gallery&width=320'), {
      method: 'GET',
    });
    assert.deepEqual(
      value(imageDimensions(await responseBytes(response), 'image/jpeg')),
      [320, 400],
    );
  });

  it('preserves the complete image aspect ratio in detail previews', async (t) => {
    const { f, ref } = await completed(t);
    const response = await f.request(url(ref, '?view=detail&width=640'), {
      method: 'GET',
    });
    assert.deepEqual(
      value(imageDimensions(await responseBytes(response), 'image/jpeg')),
      [640, 480],
    );
  });

  it('transfers fewer preview bytes than a large original', async (t) => {
    const { f, ref } = await completed(t);
    const response = await f.request(url(ref, '?view=gallery&width=320'), {
      method: 'GET',
    });
    assert.ok(
      (await response.arrayBuffer()).byteLength < f.state.result.byteLength / 10,
    );
  });

  it('keeps explicit downloads byte-for-byte identical to the original', async (t) => {
    const { f, ref } = await completed(t);
    await f.request(url(ref, '?view=gallery&width=320'), { method: 'GET' });
    const download = await f.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    assert.deepEqual(await responseBytes(download), f.state.result);
  });

  it('keeps the original download MIME type', async (t) => {
    const { f, ref } = await completed(t);
    const download = await f.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    assert.equal(download.headers.get('content-type'), 'image/png');
  });

  it('does not upscale a small source', async (t) => {
    const { f, ref } = await completed(t, { result: png({ width: 300, height: 400 }) });
    const response = await f.request(url(ref, '?view=detail&width=2048'), {
      method: 'GET',
    });
    const metadata = await (
      await codecs.open(await responseBytes(response))
    ).metadata();
    assert.deepEqual([metadata.width, metadata.height], [300, 400]);
  });

  it('keeps an already-small original when re-encoding would increase bytes', async (t) => {
    const data = png({ width: 300, height: 400 });
    const { f, ref } = await completed(t, { result: data });
    const response = await f.request(url(ref, '?view=detail&width=640'), {
      method: 'GET',
    });
    assert.ok((await response.arrayBuffer()).byteLength <= data.length);
  });

  it('resizes older stored generations without requiring a new job', async (t) => {
    const { f, ref } = await completed(t);
    const key = `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;
    const job = await (await f.bucket.get(key)).json();
    delete job.input;
    await f.bucket.put(key, JSON.stringify(job));
    assert.equal(
      (await f.request(url(ref, '?width=320'), { method: 'GET' })).status,
      200,
    );
  });

  it('does not contact BFL when a preview is requested', async (t) => {
    const { f, ref } = await completed(t);
    f.fetch.mock.resetCalls();
    await f.request(url(ref, '?width=320'), { method: 'GET' });
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('caches transformed variants instead of rendering them again', async (t) => {
    const { f, ref, renderer } = await completed(t);
    for (let n = 0; n < 2; n++)
      await f.request(url(ref, '?width=320'), { method: 'GET' });
    assert.equal(renderer.render.mock.callCount(), 1);
  });

  it('caches source dimensions used for responsive detail markup', async (t) => {
    const { f, ref, renderer } = await completed(t);
    for (let n = 0; n < 2; n++)
      await f.request(`/results/${ref.draft_id}/${ref.request_id}`, { method: 'GET' });
    assert.equal(renderer.inspect.mock.callCount(), 1);
  });

  it('requests private browser revalidation for previews', async (t) => {
    const { f, ref } = await completed(t);
    const response = await f.request(url(ref, '?width=320'), { method: 'GET' });
    assert.equal(response.headers.get('cache-control'), 'private, no-cache');
  });

  it('avoids resending unchanged preview bytes using ETags', async (t) => {
    const { f, ref } = await completed(t);
    const first = await f.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await f.request(url(ref, '?width=320'), {
      method: 'GET',
      headers: { 'if-none-match': first.headers.get('etag') },
    });
    assert.equal(response.status, 304);
  });

  it('returns no body for a revalidated preview', async (t) => {
    const { f, ref } = await completed(t);
    const first = await f.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await f.request(url(ref, '?width=320'), {
      method: 'GET',
      headers: { 'if-none-match': first.headers.get('etag') },
    });
    assert.equal((await response.arrayBuffer()).byteLength, 0);
  });

  it('checks ownership before serving a cached variant or returning 304', async (t) => {
    const { f, ref } = await completed(t);
    const first = await f.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await f.request(url(ref, '?width=320'), {
      method: 'GET',
      user: 'bob',
      headers: { 'if-none-match': first.headers.get('etag') },
    });
    assert.equal(response.status, 400);
  });

  for (const query of [
    '?width=999999',
    '?width=0',
    '?width=NaN',
    '?view=untrusted',
    '?view=gallery&width=2048',
  ]) {
    it(`rejects unbounded or unsupported transform parameters ${query}`, async (t) => {
      const { f, ref, renderer } = await completed(t);
      await f.request(url(ref, query), { method: 'GET' });
      assert.equal(renderer.render.mock.callCount(), 0);
    });
  }

  it('purges variants and dimension metadata on generation deletion', async (t) => {
    const { f, ref } = await completed(t);
    await f.request(url(ref, '?width=320'), { method: 'GET' });
    await f.request(`/results/${ref.draft_id}/${ref.request_id}`, { method: 'GET' });
    await f.tool('compose_delete_generation', ref);
    assert.equal(
      [...f.bucket.map.keys()].filter((key) => key.startsWith(previewPrefix(ref)))
        .length,
      0,
    );
  });

  it('cannot serve a cached preview of a deleted generation', async (t) => {
    const { f, ref } = await completed(t);
    await f.request(url(ref, '?width=320'), { method: 'GET' });
    await f.tool('compose_delete_generation', ref);
    assert.equal(
      (await f.request(url(ref, '?width=320'), { method: 'GET' })).status,
      400,
    );
  });

  it('purges a variant written after deletion raced its cache write', async (t) => {
    const { f, ref } = await completed(t);
    const put = f.bucket.put.bind(f.bucket);
    let raced = false;
    t.mock.method(f.bucket, 'put', async (key, value, options) => {
      if (!raced && key.startsWith(previewPrefix(ref)) && !key.endsWith('/info')) {
        raced = true;
        await f.tool('compose_delete_generation', ref);
      }
      return put(key, value, options);
    });
    await f.request(url(ref, '?width=320'), { method: 'GET' });
    assert.equal(
      [...f.bucket.map.keys()].filter((key) => key.startsWith(previewPrefix(ref)))
        .length,
      0,
    );
  });

  it('leaves originals downloadable if the image cannot be decoded for preview', async (t) => {
    const data = new Uint8Array([1, 2, 3]);
    const { f, ref } = await completed(t, { result: data });
    await f.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await f.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    assert.deepEqual(await responseBytes(response), data);
  });

  it('does not silently transfer the full original when preview decoding fails', async (t) => {
    const { f, ref } = await completed(t, { result: new Uint8Array([1, 2, 3]) });
    assert.equal(
      (await f.request(url(ref, '?width=320'), { method: 'GET' })).status,
      503,
    );
  });

  it('includes responsive image candidates in detail markup', async (t) => {
    const { f, ref } = await completed(t);
    const response = await f.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    assert.match(
      await response.text(),
      /srcset="[^"]*width=320 320w[^"]*width=2048 2048w/,
    );
  });

  it('uses gallery-sized links in the generation descriptor', async (t) => {
    const { f, ref } = await completed(t);
    const descriptor = (await f.tool('compose_generations')).generations[0];
    assert.equal(
      descriptor.image_url,
      `https://test.example${url(ref)}?view=gallery&width=480`,
    );
  });
});

describe('Portable hosted image processing', () => {
  for (const format of ['jpeg', 'png', 'webp']) {
    it(`resizes ${format} sources into a smaller JPEG preview`, async () => {
      const input = await codecs.open(png({ width: 800, height: 600 }));
      const bytes =
        format === 'png'
          ? await input.png().toBuffer()
          : format === 'jpeg'
            ? await input.jpeg({ quality: 95 }).toBuffer()
            : await input.webp({ lossless: true }).toBuffer();
      const result = await run(
        new ImagePreviewRenderer().render(source(bytes), {
          width: 320,
          view: 'detail',
          quality: 80,
        }),
      );
      assert.deepEqual(value(imageDimensions(result.data, 'image/jpeg')), [320, 240]);
    });
  }

  it('preserves transparent pixels using an alpha-capable preview format', async () => {
    const bytes = png({ width: 800, height: 600, alpha: 96 });
    const result = await run(
      new ImagePreviewRenderer().render(source(bytes), {
        width: 320,
        view: 'detail',
        quality: 80,
      }),
    );
    assert.equal((await (await codecs.open(result.data)).metadata()).hasAlpha, true);
  });

  it('applies JPEG orientation before sizing a preview', async () => {
    const input = await codecs.open(png({ width: 800, height: 400 }));
    const jpeg = await input.jpeg({ quality: 90 }).toBuffer();
    const exif = new Uint8Array(36);
    exif.set([
      255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1,
      3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
    ]);
    const bytes = new Uint8Array(jpeg.length + exif.length);
    bytes.set(jpeg.subarray(0, 2));
    bytes.set(exif, 2);
    bytes.set(jpeg.subarray(2), exif.length + 2);
    const result = await run(
      new ImagePreviewRenderer().render(source(bytes), {
        width: 320,
        view: 'detail',
        quality: 80,
      }),
    );
    assert.deepEqual(value(imageDimensions(result.data, 'image/jpeg')), [320, 640]);
  });

  it('handles a 4K source without sending its full pixel dimensions', async () => {
    const bytes = png({ width: 4096, height: 4096 });
    const result = await run(
      new ImagePreviewRenderer().render(source(bytes), {
        width: 640,
        view: 'detail',
        quality: 80,
      }),
    );
    assert.deepEqual(value(imageDimensions(result.data, 'image/jpeg')), [640, 640]);
  });
});
