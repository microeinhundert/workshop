import { Effect } from 'effect';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';
import { describe, expect, it, vi } from 'vite-plus/test';

import { imageDimensions } from '@/features/drafts/model/image-upload';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import type { PreviewSpec } from '@/features/results/model/preview-policy';

import { run, value } from './helpers/effects.ts';
import { png } from './helpers/images.ts';
import { studio, type StudioOptions } from './helpers/studio.ts';

type Ref = Record<'draft_id' | 'request_id', string>;

const codecs = createImageLibrary({ codecs: [pngCodec, jpegCodec, webpCodec] });

const url = (ref: Ref, query = '') => {
  return `/image/${ref.draft_id}/${ref.request_id}${query}`;
};

const previewPrefix = (ref: Ref) => {
  return `users/alice/previews/${ref.draft_id}/${ref.request_id}/`;
};

const responseBytes = async (response: Response) => {
  return new Uint8Array(await response.arrayBuffer());
};

const source = (data: Uint8Array) => {
  return {
    read: (offset: number, length: number) => {
      return Effect.succeed(data.subarray(offset, offset + length));
    },
    size: data.length,
  };
};

/** The renderer ignores the cache key, so these specs mirror the original inputs without one. */
const detailSpec = (width: number) => {
  return { quality: 80, view: 'detail', width } as PreviewSpec;
};

const completed = async (options: StudioOptions = {}) => {
  const renderer = new ImagePreviewRenderer();
  const render = vi.spyOn(renderer, 'render');
  const inspect = vi.spyOn(renderer, 'inspect');
  const fixture = studio({
    previewRenderer: renderer,
    result: png({ compression: 0, height: 1200, width: 1600 }),
    ...options,
  });
  const { ref } = await fixture.completed();
  return { fixture, inspect, ref, render };
};

type Fixture = ReturnType<typeof studio>;

const storedJson = async (fixture: Fixture, key: string) => {
  const stored = await fixture.bucket.get(key);
  if (stored === null) {
    throw new Error(`Missing stored object: ${key}`);
  }
  return (await stored.json()) as Record<string, unknown>;
};

const etagOf = (response: Response) => {
  const etag = response.headers.get('etag');
  if (etag === null) {
    throw new Error('The preview response has no ETag');
  }
  return etag;
};

/** Deletes the generation just before the first preview variant is cached. */
const deletingBeforeVariantWrite = (fixture: Fixture, ref: Ref) => {
  const original = fixture.bucket.put.bind(fixture.bucket);
  let raced = false;
  return async (key: string, data: Parameters<typeof original>[1], options?: Parameters<typeof original>[2]) => {
    if (!raced && key.startsWith(previewPrefix(ref)) && !key.endsWith('/info')) {
      raced = true;
      await fixture.tool('compose_delete_generation', ref);
    }
    return await original(key, data, options);
  };
};

const encode = async (format: string, input: Awaited<ReturnType<typeof codecs.open>>) => {
  if (format === 'png') {
    return await input.png().toBuffer();
  }
  if (format === 'jpeg') {
    return await input.jpeg({ quality: 95 }).toBuffer();
  }
  return await input.webp({ lossless: true }).toBuffer();
};

describe('Resized private image previews', () => {
  it('serves a genuinely resized gallery thumbnail', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.request(url(ref, '?view=gallery&width=320'), {
      method: 'GET',
    });
    expect(value(imageDimensions(await responseBytes(response), 'image/jpeg'))).toStrictEqual([320, 400]);
  });

  it('preserves the complete image aspect ratio in detail previews', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.request(url(ref, '?view=detail&width=640'), {
      method: 'GET',
    });
    expect(value(imageDimensions(await responseBytes(response), 'image/jpeg'))).toStrictEqual([640, 480]);
  });

  it('transfers fewer preview bytes than a large original', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.request(url(ref, '?view=gallery&width=320'), {
      method: 'GET',
    });
    expect((await response.arrayBuffer()).byteLength).toBeLessThan(fixture.state.result.byteLength / 10);
  });

  it('keeps explicit downloads byte-for-byte identical to the original', async () => {
    const { fixture, ref } = await completed();
    await fixture.request(url(ref, '?view=gallery&width=320'), { method: 'GET' });
    const download = await fixture.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    await expect(responseBytes(download)).resolves.toStrictEqual(fixture.state.result);
  });

  it('keeps the original download MIME type', async () => {
    const { fixture, ref } = await completed();
    const download = await fixture.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(download.headers.get('content-type')).toBe('image/png');
  });

  it('does not upscale a small source', async () => {
    const { fixture, ref } = await completed({ result: png({ height: 400, width: 300 }) });
    const response = await fixture.request(url(ref, '?view=detail&width=2048'), {
      method: 'GET',
    });
    const metadata = await (await codecs.open(await responseBytes(response))).metadata();
    expect([metadata.width, metadata.height]).toStrictEqual([300, 400]);
  });

  it('keeps an already-small original when re-encoding would increase bytes', async () => {
    const data = png({ height: 400, width: 300 });
    const { fixture, ref } = await completed({ result: data });
    const response = await fixture.request(url(ref, '?view=detail&width=640'), {
      method: 'GET',
    });
    expect((await response.arrayBuffer()).byteLength).toBeLessThanOrEqual(data.length);
  });

  it('resizes older stored generations without requiring a new job', async () => {
    const { fixture, ref } = await completed();
    const key = `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;
    const job = await storedJson(fixture, key);
    delete job.input;
    await fixture.bucket.put(key, JSON.stringify(job));
    expect((await fixture.request(url(ref, '?width=320'), { method: 'GET' })).status).toBe(200);
  });

  it('does not contact BFL when a preview is requested', async () => {
    const { fixture, ref } = await completed();
    fixture.fetch.mockClear();
    await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('caches transformed variants instead of rendering them again', async () => {
    const { fixture, ref, render } = await completed();
    for (let attempt = 0; attempt < 2; attempt++) {
      await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    }
    const renderCalls = render.mock.calls.length;
    expect(renderCalls).toBe(1);
  });

  it('caches source dimensions used for responsive detail markup', async () => {
    const { fixture, inspect, ref } = await completed();
    for (let attempt = 0; attempt < 2; attempt++) {
      await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, { method: 'GET' });
    }
    const inspectCalls = inspect.mock.calls.length;
    expect(inspectCalls).toBe(1);
  });

  it('requests private browser revalidation for previews', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    expect(response.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('avoids resending unchanged preview bytes using ETags', async () => {
    const { fixture, ref } = await completed();
    const first = await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await fixture.request(url(ref, '?width=320'), {
      headers: { 'if-none-match': etagOf(first) },
      method: 'GET',
    });
    expect(response.status).toBe(304);
  });

  it('returns no body for a revalidated preview', async () => {
    const { fixture, ref } = await completed();
    const first = await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await fixture.request(url(ref, '?width=320'), {
      headers: { 'if-none-match': etagOf(first) },
      method: 'GET',
    });
    expect((await response.arrayBuffer()).byteLength).toBe(0);
  });

  it('checks ownership before serving a cached variant or returning 304', async () => {
    const { fixture, ref } = await completed();
    const first = await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await fixture.request(url(ref, '?width=320'), {
      headers: { 'if-none-match': etagOf(first) },
      method: 'GET',
      user: 'bob',
    });
    expect(response.status).toBe(404);
  });

  it.each(['?width=999999', '?width=0', '?width=NaN', '?view=untrusted', '?view=gallery&width=2048'])('rejects unbounded or unsupported transform parameters %s', async (query) => {
    const { fixture, ref, render } = await completed();
    await fixture.request(url(ref, query), { method: 'GET' });
    expect(render).toHaveBeenCalledTimes(0);
  });

  it('purges variants and dimension metadata on generation deletion', async () => {
    const { fixture, ref } = await completed();
    await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, { method: 'GET' });
    await fixture.tool('compose_delete_generation', ref);
    expect(
      [...fixture.bucket.objects.keys()].filter((key) => {
        return key.startsWith(previewPrefix(ref));
      }),
    ).toHaveLength(0);
  });

  it('cannot serve a cached preview of a deleted generation', async () => {
    const { fixture, ref } = await completed();
    await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.request(url(ref, '?width=320'), { method: 'GET' })).status).toBe(404);
  });

  it('purges a variant written after deletion raced its cache write', async () => {
    const { fixture, ref } = await completed();
    const interceptedPut = deletingBeforeVariantWrite(fixture, ref);
    vi.spyOn(fixture.bucket, 'put').mockImplementation(interceptedPut);
    await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    expect(
      [...fixture.bucket.objects.keys()].filter((key) => {
        return key.startsWith(previewPrefix(ref));
      }),
    ).toHaveLength(0);
  });

  it('leaves originals downloadable if the image cannot be decoded for preview', async () => {
    const data = new Uint8Array([1, 2, 3]);
    const { fixture, ref } = await completed({ result: data });
    await fixture.request(url(ref, '?width=320'), { method: 'GET' });
    const response = await fixture.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    await expect(responseBytes(response)).resolves.toStrictEqual(data);
  });

  it('does not silently transfer the full original when preview decoding fails', async () => {
    const { fixture, ref } = await completed({ result: new Uint8Array([1, 2, 3]) });
    expect((await fixture.request(url(ref, '?width=320'), { method: 'GET' })).status).toBe(503);
  });

  it('includes responsive image candidates in detail markup', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    await expect(response.text()).resolves.toMatch(/srcset="[^"]*width=320 320w[^"]*width=2048 2048w/u);
  });

  it('uses gallery-sized links in the generation descriptor', async () => {
    const { fixture, ref } = await completed();
    const descriptor = (await fixture.tool('compose_generations')).generations[0];
    expect(descriptor.image_url).toBe(`https://test.example${url(ref)}?view=gallery&width=480`);
  });
});

describe('Portable hosted image processing', () => {
  it.each(['jpeg', 'png', 'webp'])('resizes %s sources into a smaller JPEG preview', async (format) => {
    const input = await codecs.open(png({ height: 600, width: 800 }));
    const bytes = await encode(format, input);
    const result = await run(new ImagePreviewRenderer().render(source(bytes), detailSpec(320)));
    expect(value(imageDimensions(result.data, 'image/jpeg'))).toStrictEqual([320, 240]);
  });

  it('preserves transparent pixels using an alpha-capable preview format', async () => {
    const bytes = png({ alpha: 96, height: 600, width: 800 });
    const result = await run(new ImagePreviewRenderer().render(source(bytes), detailSpec(320)));
    expect((await (await codecs.open(result.data)).metadata()).hasAlpha).toBe(true);
  });

  it('applies JPEG orientation before sizing a preview', async () => {
    const input = await codecs.open(png({ height: 400, width: 800 }));
    const jpeg = await input.jpeg({ quality: 90 }).toBuffer();
    const exif = new Uint8Array(36);
    exif.set([255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0]);
    const bytes = new Uint8Array(jpeg.length + exif.length);
    bytes.set(jpeg.subarray(0, 2));
    bytes.set(exif, 2);
    bytes.set(jpeg.subarray(2), exif.length + 2);
    const result = await run(new ImagePreviewRenderer().render(source(bytes), detailSpec(320)));
    expect(value(imageDimensions(result.data, 'image/jpeg'))).toStrictEqual([320, 640]);
  });

  it('handles a 4K source without sending its full pixel dimensions', async () => {
    const bytes = png({ height: 4096, width: 4096 });
    const result = await run(new ImagePreviewRenderer().render(source(bytes), detailSpec(640)));
    expect(value(imageDimensions(result.data, 'image/jpeg'))).toStrictEqual([640, 640]);
  });
});
