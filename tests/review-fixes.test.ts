import { describe, it } from '@effect/vitest';
import { assertInstanceOf, deepStrictEqual } from '@effect/vitest/utils';
import { DateTime, Deferred, Effect, Option, Schema, String } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { expect, vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { AuthenticationError } from '@/app/http/errors';
import { errorResponse } from '@/app/http/responses';
import { storageAdapters } from '@/app/r2-storage';
import { createStudioModuleLoader } from '@/app/ui/module-loader';
import { createApplication } from '@/app/worker';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { BflError, BflRequestFailed, CredentialConfigurationError, NotFoundError, OperationError, StorageConflictError } from '@/shared/model/errors';

import { draftKey } from './helpers/addresses.ts';
import { beforeFirstPut, type PutCall, reviseJson } from './helpers/bucket.ts';
import { stubClient } from './helpers/http-client.ts';
import { imageFile, png } from './helpers/images.ts';
import { respondWith } from './helpers/provider.ts';
import { studio } from './helpers/studio.ts';

/**
 * Parses JSON text into a JSON value, keeping every member.
 */
const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

/**
 * Encodes a JSON value as text.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Json));

/**
 * Fields of the structured error log the diagnostics test inspects.
 */
const ErrorLog = Schema.Struct({
  reasons: Schema.NonEmptyArray(Schema.Struct({ type: Schema.String })),
  request_id: Schema.String,
});

/**
 * Importer the Studio module loader calls with a module URL.
 */
type ImportModule = Parameters<typeof createStudioModuleLoader>[1];

/**
 * Downloads a chat attachment whose file host serves a copy of the given bytes.
 */
const downloadServing = (bytes: Uint8Array) => {
  return new ChatImageSource(stubClient(vi.fn<typeof fetch>().mockResolvedValue(new Response(new Uint8Array(bytes))))).download(imageFile());
};

/**
 * PNG header that declares a 256×256 image but ends before any chunk data.
 */
const truncatedPng = () => {
  const bytes = new Uint8Array(25);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 256);
  view.setUint32(20, 256);

  return bytes;
};

/**
 * Valid PNG whose first compressed pixel byte is flipped.
 */
const corruptPixelData = () => {
  const bytes = png();
  // Latin-1 decodes one character per byte, so string offsets are byte offsets.
  const chunkType = Option.getOrThrow(String.indexOf('IDAT')(new TextDecoder('latin1').decode(bytes)));

  return bytes.with(chunkType + 4, bytes[chunkType + 4] ^ 255);
};

/**
 * Module importer that serves a stale or fresh Gallery export depending on the version query.
 */
const importGalleryVersion = async (url: string) => {
  const version = new URL(url).searchParams.get('v');

  return await Promise.resolve({
    Gallery: () => {
      return version;
    },
  });
};

/**
 * Provider submission that signals its start and answers only once the test releases it.
 */
const heldSubmission = (entered: Deferred.Deferred<void>, released: Deferred.Deferred<Response>) => {
  return async () => {
    Effect.runSync(Deferred.succeed(entered, undefined));

    return await Effect.runPromise(Deferred.await(released));
  };
};

/**
 * Matches a conditional write to one storage key.
 */
const isConditionalWriteTo = (key: string) => {
  return (write: PutCall) => {
    return write.key === key && write.options?.onlyIf !== undefined;
  };
};

/**
 * Random source that crashes with a defect whose message carries private data.
 */
const failingRandomBytes = () => {
  throw new TypeError('https://private.example/path?secret=key');
};

/**
 * Tool request that crashes on an id generator defect whose message carries private data.
 */
const crashingToolRequest = async () => {
  const handler = createApplication({ random: SecureRandom.make(failingRandomBytes) });

  return await handler(
    new Request('https://studio.example/api/tool', {
      body: encodeJson({ arguments: {}, name: 'compose_create' }),
      headers: { 'content-type': 'application/json', 'oai-authenticated-user-id': 'alice', origin: 'https://studio.example' },
      method: 'POST',
    }),
    { BUCKET: new MemoryBucket() },
  );
};

describe('Reviewed submission and upload regressions', () => {
  it('preserves a draft revision made while submission is in flight', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    const entered = Deferred.makeUnsafe<void>();
    const released = Deferred.makeUnsafe<Response>();
    fixture.fetch.mockImplementation(heldSubmission(entered, released));
    const submission = fixture.tool('compose_generate', ref);
    await Effect.runPromise(Deferred.await(entered));
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
    Deferred.doneUnsafe(released, Effect.succeed(Response.json({ id: 'mock', polling_url: 'https://api.bfl.ai/result' })));
    await submission;
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
  });

  it.each([
    ['truncated PNG', truncatedPng],
    ['corrupt pixel data', corruptPixelData],
  ])('rejects %s before attaching an image', async (_name, data) => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    fixture.fetch.mockImplementation(
      respondWith(() => {
        return new Response(data());
      }),
    );
    expect((await fixture.api('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' })).status).toBe(400);
  });

  it('retries submission metadata against a concurrently revised storage object', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    const key = draftKey(draft.id);
    beforeFirstPut(fixture.bucket, isConditionalWriteTo(key), async () => {
      return await reviseJson(fixture.bucket, key, (record) => {
        return { ...record, resolution: '4k' };
      });
    });
    await Effect.runPromise(storageAdapters(fixture.bucket, 'alice').compositions.markSubmitted(draft.id, 'request', DateTime.makeUnsafe('2026-11-18T00:00:00.000Z')));
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
  });

  it.effect('keeps original uploaded bytes after successful decoding', () => {
    const bytes = png();

    return Effect.gen(function* () {
      deepStrictEqual((yield* downloadServing(bytes)).data, bytes);
    });
  });
});

describe('Uploaded JPEG decoding', () => {
  it.effect('accepts a fully decoded JPEG without re-encoding its uploaded bytes', () => {
    return Effect.gen(function* () {
      const image = yield* Effect.promise(async () => {
        return await createImageLibrary({ codecs: [pngCodec, jpegCodec] }).open(png());
      });

      const bytes = yield* Effect.promise(async () => {
        return await image.jpeg().toBuffer();
      });

      deepStrictEqual((yield* downloadServing(bytes)).data, bytes);
    });
  });

  it.effect('rejects a JPEG header with no decodable image payload', () => {
    const bytes = new Uint8Array(25);
    bytes.set([255, 216, 255, 192, 0, 17, 8, 1, 0, 1, 0]);

    return Effect.gen(function* () {
      assertInstanceOf(yield* Effect.flip(downloadServing(bytes)), Error);
    });
  });
});

describe('Version-aware client module loading', () => {
  it('imports the requested version instead of reusing stale component exports', async () => {
    const loader = createStudioModuleLoader('https://studio.example', importGalleryVersion);
    const stale = await loader('/assets/studio.js?v=old', 'Gallery');
    await expect(loader('/assets/studio.js?v=new', 'Gallery')).resolves.not.toBe(stale);
  });

  it('rejects another origin before importing a module', async () => {
    const importing = vi.fn<ImportModule>();
    const loader = createStudioModuleLoader('https://studio.example', importing);
    await expect(loader('https://evil.example/assets/studio.js?v=new', 'Gallery')).rejects.toBeInstanceOf(Error);
    expect(importing).not.toHaveBeenCalled();
  });
});

describe('HTTP failure classification and diagnostics', () => {
  it.each([
    { failure: new AuthenticationError({ message: 'Sign in' }), status: 401 },
    { failure: new NotFoundError({ message: 'Missing' }), status: 404 },
    { failure: new StorageConflictError({ message: 'Conflict' }), status: 409 },
    { failure: new BflError({ message: 'Provider unavailable', reason: new BflRequestFailed() }), status: 502 },
    { failure: new OperationError({ message: 'Storage unavailable' }), status: 503 },
    { failure: new CredentialConfigurationError({ message: 'Configuration unavailable' }), status: 500 },
  ])('classifies $failure._tag as HTTP $status', ({ failure, status }) => {
    expect(errorResponse(failure).status).toBe(status);
  });

  it('keeps the upstream failure status on a server-rendered connection error', async () => {
    const fixture = studio();
    fixture.fetch.mockResolvedValue(new Response(null, { status: 503 }));
    const response = await fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });
    expect(response.status).toBe(502);
  });

  it('logs a sanitized cause and correlates the safe 500 response', async () => {
    const logs = vi.spyOn(console, 'error').mockReturnValue(undefined);
    const response = await crashingToolRequest();
    const logged = decodeJson(logs.mock.calls[0][0]);
    const record = Schema.decodeUnknownSync(ErrorLog)(logged);
    expect(record.request_id).toBe(response.headers.get('x-request-id'));
    expect(record.reasons[0].type).toBe('TypeError');
    expect(encodeJson(logged)).not.toMatch(/secret|private\.example|key/u);
  });
});
