import { storageAdapters } from '../worker/adapters/outbound/r2-storage.ts';
import { createImageLibrary } from 'purejsimage/browser';
import { pngCodec } from 'purejsimage/codecs/png';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Effect } from 'effect';
import { studio } from './helpers/studio.mjs';
import { run } from './helpers/effects.mjs';
import { png } from './helpers/images.mjs';
import { ChatImageSource } from '../worker/adapters/outbound/chat-image-source.ts';
import { createStudioModuleLoader } from '../worker/ui/module-loader.ts';
import { errorResponse } from '../worker/adapters/inbound/responses.ts';
import { AuthenticationError } from '../worker/adapters/inbound/errors.ts';
import {
  NotFoundError,
  StorageConflictError,
  BflError,
  OperationError,
  CredentialConfigurationError,
} from '../worker/application/errors.ts';
import { createApplication } from '../worker/index.js';
import { MemoryBucket } from '../scripts/lib/memory-bucket.mjs';

describe('Reviewed submission and upload regressions', () => {
  it('preserves a draft revision made while submission is in flight', async (t) => {
    const f = studio(t),
      { draft, ref } = await f.prepared();
    let entered, release;
    const waiting = new Promise((resolve) => {
      entered = resolve;
    });
    f.fetch.mock.mockImplementation(async () => {
      entered();
      return new Promise((resolve) => {
        release = () =>
          resolve(
            Response.json({ id: 'mock', polling_url: 'https://api.bfl.ai/result' }),
          );
      });
    });
    const submission = f.tool('compose_generate', ref);
    await waiting;
    await f.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
    release();
    await submission;
    assert.equal(
      (await f.tool('compose_read', { draft_id: draft.id })).resolution,
      '4k',
    );
  });
  for (const [name, data] of [
    [
      'truncated PNG',
      () => {
        const bytes = new Uint8Array(25);
        bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
        const view = new DataView(bytes.buffer);
        view.setUint32(16, 256);
        view.setUint32(20, 256);
        return bytes;
      },
    ],
    [
      'corrupt pixel data',
      () => {
        const bytes = png();
        const start = Buffer.from(bytes).indexOf('IDAT') + 4;
        bytes[start] ^= 255;
        return bytes;
      },
    ],
  ]) {
    it(`rejects ${name} before attaching an image`, async (t) => {
      const f = studio(t),
        draft = await f.tool('compose_create');
      f.fetch.mock.mockImplementation(async () => new Response(data()));
      const result = await f.api('compose_attach_image', {
        draft_id: draft.id,
        role: 'scene',
        file: {
          file_id: 'file',
          download_url: 'https://files.oaiusercontent.com/photo',
        },
      });
      assert.equal(result.status, 400);
    });
  }
  it('retries submission metadata against a concurrently revised storage object', async (t) => {
    const f = studio(t),
      { draft } = await f.prepared(),
      key = `users/alice/drafts/${draft.id}`;
    const original = f.bucket.put.bind(f.bucket);
    let changed = false;
    t.mock.method(f.bucket, 'put', async (path, data, options) => {
      if (path === key && options?.onlyIf && !changed) {
        changed = true;
        const current = await (await f.bucket.get(key)).json();
        await original(key, JSON.stringify({ ...current, resolution: '4k' }));
      }
      return original(path, data, options);
    });
    await run(
      storageAdapters(f.bucket, 'alice').compositions.markSubmitted(
        draft.id,
        'request',
        '2026-11-18T00:00:00.000Z',
      ),
    );
    assert.equal(
      (await f.tool('compose_read', { draft_id: draft.id })).resolution,
      '4k',
    );
  });
  it('keeps original uploaded bytes after successful decoding', async () => {
    const bytes = png();
    const image = await run(
      new ChatImageSource(async () => new Response(bytes)).download({
        file_id: 'file',
        download_url: 'https://files.oaiusercontent.com/photo',
      }),
    );
    assert.deepEqual(image.data, bytes);
  });
});
it('accepts a fully decoded JPEG without re-encoding its uploaded bytes', async () => {
  const image = await createImageLibrary({ codecs: [pngCodec, jpegCodec] }).open(png());
  const bytes = await image.jpeg().toBuffer();
  const result = await run(
    new ChatImageSource(async () => new Response(bytes)).download({
      file_id: 'file',
      download_url: 'https://files.oaiusercontent.com/photo',
    }),
  );
  assert.deepEqual(result.data, bytes);
});
describe('Version-aware client module loading', () => {
  it('imports the requested version instead of reusing stale component exports', async () => {
    const before = () => {},
      after = () => {};
    const loader = createStudioModuleLoader('https://studio.example', async (url) => ({
      Gallery: url.endsWith('v=old') ? before : after,
    }));
    assert.notEqual(
      await loader('/assets/studio.js?v=old', 'Gallery'),
      await loader('/assets/studio.js?v=new', 'Gallery'),
    );
  });
  it('rejects another origin before importing a module', async (t) => {
    const importing = t.mock.fn();
    const loader = createStudioModuleLoader('https://studio.example', importing);
    await assert.rejects(
      loader('https://evil.example/assets/studio.js?v=new', 'Gallery'),
    );
    assert.equal(importing.mock.callCount(), 0);
  });
});
describe('HTTP failure classification and diagnostics', () => {
  for (const [error, status] of [
    [new AuthenticationError('Sign in'), 401],
    [new NotFoundError('Missing'), 404],
    [new StorageConflictError('Conflict'), 409],
    [new BflError('Provider unavailable'), 502],
    [new OperationError('Storage unavailable'), 503],
    [new CredentialConfigurationError('Configuration unavailable'), 500],
  ]) {
    it(`classifies ${error._tag} as HTTP ${status}`, () => {
      assert.equal(errorResponse(error).status, status);
    });
  }
  it('keeps the upstream failure status on a server-rendered connection error', async (t) => {
    const f = studio(t);
    f.fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }));
    const response = await f.request('/actions/connection', {
      body: new URLSearchParams({ key: 'mock-valid-key' }),
    });
    assert.equal(response.status, 502);
  });
  it('logs a sanitized cause and correlates the safe 500 response', async (t) => {
    const logs = t.mock.method(console, 'error', () => {});
    const handler = createApplication(
      { BUCKET: new MemoryBucket() },
      {
        ids: {
          next: Effect.die(new TypeError('https://private.example/path?secret=key')),
        },
      },
    );
    const response = await handler(
      new Request('https://studio.example/api/tool', {
        method: 'POST',
        headers: {
          origin: 'https://studio.example',
          'content-type': 'application/json',
          'oai-authenticated-user-id': 'alice',
        },
        body: JSON.stringify({ name: 'compose_create', arguments: {} }),
      }),
    );
    const record = JSON.parse(logs.mock.calls[0].arguments[0]);
    assert.equal(record.request_id, response.headers.get('x-request-id'));
    assert.equal(record.reasons[0].type, 'TypeError');
    assert.doesNotMatch(JSON.stringify(record), /secret|private\.example|key/);
  });
});

it('rejects a JPEG header with no decodable image payload', async () => {
  const bytes = new Uint8Array(25);
  bytes.set([255, 216, 255, 192, 0, 17, 8, 1, 0, 1, 0]);
  await assert.rejects(
    run(
      new ChatImageSource(async () => new Response(bytes)).download({
        file_id: 'file',
        download_url: 'https://files.oaiusercontent.com/photo',
      }),
    ),
  );
});
