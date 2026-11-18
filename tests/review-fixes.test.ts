import { Effect } from 'effect';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { describe, expect, it, vi } from 'vite-plus/test';

import { AuthenticationError } from '@/app/http/errors';
import { errorResponse } from '@/app/http/responses';
import { storageAdapters } from '@/app/r2-storage';
import { createStudioModuleLoader } from '@/app/ui/module-loader';
import { createApplication } from '@/app/worker';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { BflError, CredentialConfigurationError, NotFoundError, OperationError, StorageConflictError } from '@/shared/model/errors';

import { MemoryBucket } from '../scripts/lib/memory-bucket.ts';
import { run } from './helpers/effects.ts';
import { png } from './helpers/images.ts';
import { studio } from './helpers/studio.ts';

type Studio = ReturnType<typeof studio>;

const PHOTO = {
  download_url: 'https://files.oaiusercontent.com/photo',
  file_id: 'file',
};

/** Promise with externally controlled settlement (Promise.withResolvers is outside the ES2023 lib). */
const deferred = <Value>() => {
  const settlement: { resolve?: (value: Value) => void } = {};
  const promise = new Promise<Value>((resolve) => {
    settlement.resolve = resolve;
  });
  return {
    promise,
    resolve: (value: Value) => {
      settlement.resolve?.(value);
    },
  };
};

const downloadServing = async (bytes: Uint8Array) => {
  return await run(
    new ChatImageSource(async () => {
      return await Promise.resolve(new Response(bytes as Uint8Array<ArrayBuffer>));
    }).download(PHOTO),
  );
};

const truncatedPng = () => {
  const bytes = new Uint8Array(25);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 256);
  view.setUint32(20, 256);
  return bytes;
};

const corruptPixelData = () => {
  const bytes = png();
  const start = Buffer.from(bytes).indexOf('IDAT') + 4;
  bytes[start] ^= 255;
  return bytes;
};

/** Revises the stored draft to 4k just before the first conditional write to it lands. */
const reviseBeforeFirstConditionalPut = (fixture: Studio, key: string) => {
  const original = fixture.bucket.put.bind(fixture.bucket);
  let isChanged = false;
  vi.spyOn(fixture.bucket, 'put').mockImplementation(async (path, data, options) => {
    if (path === key && options?.onlyIf !== undefined && !isChanged) {
      isChanged = true;
      const current = await (await fixture.bucket.get(key))?.json();
      await original(key, JSON.stringify({ ...(current as object), resolution: '4k' }));
    }
    return await original(path, data, options);
  });
};

const staleGallery = () => {
  return 'old';
};

const freshGallery = () => {
  return 'new';
};

const importGalleryVersion = async (url: string) => {
  if (url.endsWith('v=old')) {
    return await Promise.resolve({ Gallery: staleGallery });
  }
  return await Promise.resolve({ Gallery: freshGallery });
};

describe('Reviewed submission and upload regressions', () => {
  it('preserves a draft revision made while submission is in flight', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    const entered = deferred<void>();
    const released = deferred<Response>();
    fixture.fetch.mockImplementation(async () => {
      entered.resolve();
      return await released.promise;
    });
    const submission = fixture.tool('compose_generate', ref);
    await entered.promise;
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
    released.resolve(Response.json({ id: 'mock', polling_url: 'https://api.bfl.ai/result' }));
    await submission;
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
  });

  it.each([
    ['truncated PNG', truncatedPng],
    ['corrupt pixel data', corruptPixelData],
  ])('rejects %s before attaching an image', async (_name, data) => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    fixture.fetch.mockImplementation(async () => {
      return await Promise.resolve(new Response(data()));
    });
    const result = await fixture.api('compose_attach_image', {
      draft_id: draft.id,
      file: {
        download_url: 'https://files.oaiusercontent.com/photo',
        file_id: 'file',
      },
      role: 'scene',
    });
    expect(result.status).toBe(400);
  });

  it('retries submission metadata against a concurrently revised storage object', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    reviseBeforeFirstConditionalPut(fixture, `users/alice/drafts/${draft.id}`);
    await run(storageAdapters(fixture.bucket.asR2Bucket(), 'alice').compositions.markSubmitted(draft.id, 'request', '2026-11-18T00:00:00.000Z'));
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
  });

  it('keeps original uploaded bytes after successful decoding', async () => {
    const bytes = png();
    const image = await downloadServing(bytes);
    expect(image.data).toStrictEqual(bytes);
  });
});

describe('Uploaded JPEG decoding', () => {
  it('accepts a fully decoded JPEG without re-encoding its uploaded bytes', async () => {
    const image = await createImageLibrary({ codecs: [pngCodec, jpegCodec] }).open(png());
    const bytes = await image.jpeg().toBuffer();
    const result = await downloadServing(bytes);
    expect(result.data).toStrictEqual(bytes);
  });

  it('rejects a JPEG header with no decodable image payload', async () => {
    const bytes = new Uint8Array(25);
    bytes.set([255, 216, 255, 192, 0, 17, 8, 1, 0, 1, 0]);
    await expect(downloadServing(bytes)).rejects.toBeInstanceOf(Error);
  });
});

describe('Version-aware client module loading', () => {
  it('imports the requested version instead of reusing stale component exports', async () => {
    const loader = createStudioModuleLoader('https://studio.example', importGalleryVersion);
    const stale = await loader('/assets/studio.js?v=old', 'Gallery');
    await expect(loader('/assets/studio.js?v=new', 'Gallery')).resolves.not.toBe(stale);
  });

  it('rejects another origin before importing a module', async () => {
    const importing = vi.fn<(url: string) => Promise<Record<string, unknown>>>();
    const loader = createStudioModuleLoader('https://studio.example', importing);
    await expect(loader('https://evil.example/assets/studio.js?v=new', 'Gallery')).rejects.toBeInstanceOf(Error);
    expect(importing).not.toHaveBeenCalled();
  });
});

describe('HTTP failure classification and diagnostics', () => {
  it.each([
    { failure: new AuthenticationError('Sign in'), status: 401 },
    { failure: new NotFoundError('Missing'), status: 404 },
    { failure: new StorageConflictError('Conflict'), status: 409 },
    { failure: new BflError('Provider unavailable'), status: 502 },
    { failure: new OperationError('Storage unavailable'), status: 503 },
    { failure: new CredentialConfigurationError('Configuration unavailable'), status: 500 },
  ])('classifies $failure._tag as HTTP $status', ({ failure, status }) => {
    expect(errorResponse(failure).status).toBe(status);
  });

  it('keeps the upstream failure status on a server-rendered connection error', async () => {
    const fixture = studio();
    fixture.fetch.mockImplementation(async () => {
      return await Promise.resolve(new Response(null, { status: 503 }));
    });
    const response = await fixture.request('/actions/connection', {
      body: new URLSearchParams({ key: 'mock-valid-key' }),
    });
    expect(response.status).toBe(502);
  });

  it('logs a sanitized cause and correlates the safe 500 response', async () => {
    const logs = vi.spyOn(console, 'error').mockReturnValue(undefined);
    const handler = createApplication(
      { BUCKET: new MemoryBucket().asR2Bucket() },
      {
        ids: {
          next: Effect.die(new TypeError('https://private.example/path?secret=key')),
        },
      },
    );
    const response = await handler(
      new Request('https://studio.example/api/tool', {
        body: JSON.stringify({ arguments: {}, name: 'compose_create' }),
        headers: {
          'content-type': 'application/json',
          'oai-authenticated-user-id': 'alice',
          origin: 'https://studio.example',
        },
        method: 'POST',
      }),
    );
    const record = JSON.parse(logs.mock.calls[0][0] as string);
    expect(record.request_id).toBe(response.headers.get('x-request-id'));
    expect(record.reasons[0].type).toBe('TypeError');
    expect(JSON.stringify(record)).not.toMatch(/secret|private\.example|key/u);
  });
});
