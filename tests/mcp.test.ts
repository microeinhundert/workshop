import { describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { imageFile } from './helpers/images.ts';
import { studio } from './helpers/studio.ts';
import { encodeJson, type WireArguments } from './helpers/wire.ts';

/**
 * Parses one JSON log line into its message and annotations.
 */
const decodeLog = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({ annotations: Schema.Record(Schema.String, Schema.Json), message: Schema.String })));

/**
 * Reads the calls captured by the fixture's console spy; spying again returns that same spy.
 */
const consoleCalls = (level: 'info' | 'warn') => {
  return vi.spyOn(console, level).mock.calls;
};

/**
 * First structured warning the Worker logged.
 */
const firstWarning = Effect.suspend(() => {
  return decodeLog(consoleCalls('warn')[0][0]);
});

/**
 * Attaches a scene through MCP from the given native file fields, and returns the fixture and response.
 */
const attachThroughMcp = Effect.fn('attachThroughMcp')(function* (file?: WireArguments) {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');
  const response = yield* fixture.call('compose_attach_image', { draft_id: draft.id, file, role: 'scene' });

  return { fixture, response };
});

/**
 * Attachment whose file host refuses access.
 */
const forbiddenAttachment = Effect.gen(function* () {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');
  fixture.fetch.mockResolvedValue(new Response(null, { status: 403 }));
  yield* fixture.call('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' });
});

/**
 * Attaches a file from a URL the Studio must reject, returning the response and its warning log.
 */
const rejectedUrl = Effect.fn('rejectedUrl')(function* (downloadUrl: string) {
  const attempt = yield* attachThroughMcp({ ...imageFile(), download_url: downloadUrl });
  const warning = yield* firstWarning;

  return { ...attempt, log: warning.annotations };
});

describe('MCP transport', () => {
  it.effect('exposes the tool list through JSON-RPC', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.rpc('tools/list')).result.tools.length).toBeGreaterThan(0);
    });
  });

  it.effect('does not expose custom UI resources', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.rpc('resources/list')).result.resources).toStrictEqual([]);
    });
  });

  it.effect('rejects calls to the retired upload tool', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.call('compose_upload');
      expect(response.isError).toBe(true);
      expect(response.content[0].text).toMatch(/Unknown tool/u);
    });
  });

  it.effect('does not make network requests for the retired upload tool', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.call('compose_upload');
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('reports a missing native file input with an actionable code', () => {
    return Effect.gen(function* () {
      const { response } = yield* attachThroughMcp();
      expect(response.structuredContent.error.code).toBe('ATTACHMENT_FILE_INPUT_REQUIRED');
    });
  });

  it.effect('does not recommend retrying a missing file binding', () => {
    return Effect.gen(function* () {
      const { response } = yield* attachThroughMcp();
      expect(response.structuredContent.error.retryable).toBe(false);
    });
  });

  it.effect('records the upstream HTTP status in upload failure logs', () => {
    return Effect.gen(function* () {
      yield* forbiddenAttachment;
      const warning = yield* firstWarning;
      expect(warning.message).toBe('compose_attachment_failed');
      expect(warning.annotations).toMatchObject({ code: 'ATTACHMENT_HTTP_ERROR', http_status: 403, stage: 'download', tool: 'compose_attach_image' });
    });
  });

  it.effect('keeps file URLs and IDs out of upload diagnostics', () => {
    return Effect.gen(function* () {
      yield* forbiddenAttachment;
      const logged = yield* encodeJson(Array.appendAll(consoleCalls('info'), consoleCalls('warn')));
      expect(logged).not.toMatch(/test-private|file-scene|oaiusercontent/u);
    });
  });
});

describe('Attachment URL rejection diagnostics', () => {
  it.effect('records only the rejected HTTP hostname', () => {
    return Effect.gen(function* () {
      const { log } = yield* rejectedUrl('https://unknown.example/private-photo?signature=secret');
      expect(log.download_host).toBe('unknown.example');
    });
  });

  it.effect.each([
    ['untrusted_host', 'https://unknown.example/photo?signature=secret'],
    ['non_https_url', 'http://files.oaiusercontent.com/photo?signature=secret'],
    ['embedded_credentials', 'https://private:secret@files.oaiusercontent.com/photo'],
    ['nonstandard_port', 'https://files.oaiusercontent.com:444/photo'],
    ['url_fragment', 'https://files.oaiusercontent.com/photo#secret'],
  ])('reports the specific %s rejection', ([reason, url]) => {
    return Effect.gen(function* () {
      const { response } = yield* rejectedUrl(url);
      expect(response.structuredContent.error.url_rejection).toBe(reason);
    });
  });

  it.effect('omits file pointers from non-HTTP hostname diagnostics', () => {
    return Effect.gen(function* () {
      const { log } = yield* rejectedUrl('sediment://file-secret');
      expect(log.download_host).toBeNull();
    });
  });

  it.effect('keeps signed URL secrets out of the failure response and logs', () => {
    return Effect.gen(function* () {
      const { log, response } = yield* rejectedUrl('https://private:password@unknown.example/private-photo?signature=secret#fragment');
      const captured = yield* encodeJson({ log, response });
      expect(captured).not.toMatch(/password|private-photo|signature|secret|fragment/u);
    });
  });

  it.effect('rejects an unsupported host before fetching it', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* rejectedUrl('https://unknown.example/photo');
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });
});
