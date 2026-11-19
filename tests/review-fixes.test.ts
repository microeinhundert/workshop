import { describe, it } from '@effect/vitest';
import { assertInstanceOf, deepStrictEqual } from '@effect/vitest/utils';
import { Array, DateTime, Deferred, Effect, Fiber, Option, Predicate, Schema, String } from 'effect';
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
import { decodeJson, encodeJson } from './helpers/wire.ts';

/**
 * Fields of the structured error log the diagnostics test inspects.
 */
const ErrorLog = Schema.Struct({
  annotations: Schema.Struct({ error_type: Schema.String, method: Schema.String, request_id: Schema.String, route: Schema.String }),
  message: Schema.Literal('studio_request_defect'),
});

/**
 * Fields of the structured error log a defective tool call writes: the only error line, with the tool's name.
 */
const ToolErrorLog = Schema.Struct({
  annotations: Schema.Struct({ error_type: Schema.Literal('TypeError'), request_id: Schema.String, tool: Schema.Literal('compose_create') }),
  message: Schema.Literal('studio_request_defect'),
});

/**
 * Every line the Worker logged at any level, as JSON text.
 */
const loggedText = Effect.gen(function* () {
  const lines = Array.flatMap(['error', 'info', 'warn'] as const, (level) => {
    return vi.spyOn(console, level).mock.calls;
  });

  return yield* encodeJson(lines);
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
const importGalleryVersion = (url: string) => {
  const version = new URL(url).searchParams.get('v');

  return Effect.runPromise(
    Effect.succeed({
      Gallery: () => {
        return version;
      },
    }),
  );
};

/**
 * Loads the Gallery export of a module URL through a Studio module loader, which may answer synchronously or with a Promise.
 */
const loadGallery = (loader: ReturnType<typeof createStudioModuleLoader>, moduleUrl: string) => {
  return Effect.suspend(() => {
    const loaded = loader(moduleUrl, 'Gallery');

    if (Predicate.isPromise(loaded)) {
      return Effect.promise(() => {
        return loaded;
      });
    }

    return Effect.succeed(loaded);
  });
};

/**
 * Provider submission that signals its start and answers only once the test releases it.
 */
const heldSubmission = (entered: Deferred.Deferred<void>, released: Deferred.Deferred<Response>) => {
  return () => {
    return Effect.runPromise(
      Effect.gen(function* () {
        yield* Deferred.succeed(entered, undefined);

        return yield* Deferred.await(released);
      }),
    );
  };
};

/**
 * Matches a conditional write to one storage key.
 */
const isConditionalWriteTo = (key: string) => {
  return (write: PutCall) => {
    return Effect.succeed(write.key === key && write.options?.onlyIf !== undefined);
  };
};

/**
 * Random source that crashes with a defect whose message carries private data.
 */
const failingRandomBytes = () => {
  throw new TypeError('https://private.example/path?secret=key');
};

/**
 * Answers every provider call as a verified key.
 */
const verifiedKey = () => {
  return Promise.resolve(Response.json({ credits: 1 }));
};

/**
 * Connection form submission that crashes on a credential vault defect whose message carries private data.
 */
const crashingConnectionRequest = Effect.gen(function* () {
  const handler = createApplication({ fetch: verifiedKey, random: SecureRandom.make(failingRandomBytes) });

  const request = new Request('https://studio.example/actions/connection', {
    body: new URLSearchParams({ key: 'mock-valid-key' }),
    headers: { 'oai-authenticated-user-id': 'alice', origin: 'https://studio.example' },
    method: 'POST',
  });

  return yield* Effect.promise(() => {
    return handler(request, { BUCKET: new MemoryBucket(), CREDENTIAL_ENCRYPTION_KEY: String.repeat(32)('ab') });
  });
});

describe('Reviewed submission and upload regressions', () => {
  it.effect('preserves a draft revision made while submission is in flight', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;
      const entered = yield* Deferred.make<void>();
      const released = yield* Deferred.make<Response>();
      fixture.fetch.mockImplementation(heldSubmission(entered, released));
      const submission = yield* Effect.forkChild(fixture.tool('compose_generate', ref));
      yield* Deferred.await(entered);
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
      yield* Deferred.succeed(released, Response.json({ id: 'mock', polling_url: 'https://api.bfl.ai/result' }));
      yield* Fiber.join(submission);
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
    });
  });

  it.effect.each([
    ['truncated PNG', truncatedPng],
    ['corrupt pixel data', corruptPixelData],
  ] as const)('rejects %s before attaching an image', ([, data]) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');
      fixture.fetch.mockImplementation(
        respondWith(() => {
          return new Response(data());
        }),
      );
      expect((yield* fixture.toolError('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' })).message).toMatch(/valid JPEG or PNG/u);
    });
  });

  it.effect('retries submission metadata against a concurrently revised storage object', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      const key = draftKey(draft.id);

      beforeFirstPut(
        fixture.bucket,
        isConditionalWriteTo(key),
        reviseJson(fixture.bucket, key, (record) => {
          return { ...record, resolution: '4k' };
        }),
      );

      yield* storageAdapters(fixture.bucket, 'alice').compositions.markSubmitted(draft.id, 'request', DateTime.makeUnsafe('2026-11-18T00:00:00.000Z'));
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
    });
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
      const image = yield* Effect.promise(() => {
        return createImageLibrary({ codecs: [pngCodec, jpegCodec] }).open(png());
      });

      const bytes = yield* Effect.promise(() => {
        return image.jpeg().toBuffer();
      });

      deepStrictEqual((yield* downloadServing(bytes)).data, bytes);
    });
  });

  it.effect('rejects a JPEG header with no decodable image payload', () => {
    const bytes = new Uint8Array(25);
    bytes.set([255, 216, 255, 192, 0, 17, 8, 1, 0, 1, 0]);

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(bytes));
      assertInstanceOf(failure, Error);
    });
  });
});

describe('Version-aware client module loading', () => {
  it.effect('imports the requested version instead of reusing stale component exports', () => {
    return Effect.gen(function* () {
      const loader = createStudioModuleLoader('https://studio.example', importGalleryVersion);

      const stale = yield* loadGallery(loader, '/assets/studio.js?v=old');

      const fresh = yield* loadGallery(loader, '/assets/studio.js?v=new');

      expect(fresh).not.toBe(stale);
    });
  });

  it.effect('rejects another origin before importing a module', () => {
    return Effect.gen(function* () {
      const importing = vi.fn<ImportModule>();
      const loader = createStudioModuleLoader('https://studio.example', importing);

      const rejection = yield* loadGallery(loader, 'https://evil.example/assets/studio.js?v=new').pipe(
        Effect.catchDefect((defect) => {
          return Effect.succeed(defect);
        }),
      );

      expect(rejection).toBeInstanceOf(Error);
      expect(importing).not.toHaveBeenCalled();
    });
  });
});

describe('HTTP failure classification and diagnostics', () => {
  it.each([
    { failure: AuthenticationError.make({ message: 'Sign in' }), status: 401 },
    { failure: NotFoundError.make({ message: 'Missing' }), status: 404 },
    { failure: StorageConflictError.make({ message: 'Conflict' }), status: 409 },
    { failure: BflError.make({ message: 'Provider unavailable', reason: BflRequestFailed.make() }), status: 502 },
    { failure: OperationError.make({ message: 'Storage unavailable' }), status: 503 },
    { failure: CredentialConfigurationError.make({ message: 'Configuration unavailable' }), status: 500 },
  ])('classifies $failure._tag as HTTP $status', ({ failure, status }) => {
    expect(errorResponse(failure).status).toBe(status);
  });

  it.effect('keeps the upstream failure status on a server-rendered connection error', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      fixture.fetch.mockResolvedValue(new Response(null, { status: 503 }));
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });
      expect(response.status).toBe(502);
    });
  });

  it.effect('reports an MCP tool defect without its message or stack and correlates the error result', () => {
    return Effect.gen(function* () {
      const errors = vi.spyOn(console, 'error').mockReturnValue(undefined);
      const fixture = yield* studio({ random: SecureRandom.make(failingRandomBytes) });
      const failure = yield* fixture.toolError('compose_create');
      const [[line]] = errors.mock.calls;
      const logged = yield* decodeJson(line);
      const record = yield* Schema.decodeUnknownEffect(ToolErrorLog)(logged);
      const text = yield* loggedText;
      expect(errors).toHaveBeenCalledTimes(1);
      expect(failure.message).toContain(record.annotations.request_id);
      expect(text).not.toMatch(/secret|private\.example|review-fixes/u);
    });
  });

  it.effect('logs a sanitized cause and correlates the safe 500 response', () => {
    return Effect.gen(function* () {
      const logs = vi.spyOn(console, 'error').mockReturnValue(undefined);
      const response = yield* crashingConnectionRequest;
      const logged = yield* decodeJson(logs.mock.calls[0][0]);
      const record = yield* Schema.decodeUnknownEffect(ErrorLog)(logged);
      expect(record.annotations.request_id).toBe(response.headers.get('x-request-id'));
      expect(record.annotations.error_type).toBe('TypeError');
      expect(record.annotations.route).toBe('/actions/connection');
      const text = yield* encodeJson(logged);
      expect(text).not.toMatch(/secret|private\.example|key/u);
    });
  });
});
