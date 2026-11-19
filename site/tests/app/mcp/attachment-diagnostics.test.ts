import { describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { everyLoggedLine, loggedLines } from '#tests/helpers/logs.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { attachmentFailureOf, summaryText } from '#tests/helpers/tool-outcomes.ts';
import { encodeJson, type WireArguments } from '#tests/helpers/wire.ts';

/**
 * Parses JSON log lines into their messages and annotations.
 */
const decodeLogs = Schema.decodeUnknownEffect(Schema.Array(Schema.fromJsonString(Schema.Struct({ annotations: Schema.Record(Schema.String, Schema.Json), message: Schema.String }))));

/**
 * First structured warning the Worker logged.
 */
const firstWarning = Effect.gen(function* () {
  const warnings = yield* Effect.flatMap(loggedLines('warn'), decodeLogs);

  return yield* Effect.fromOption(Array.head(warnings));
});

/**
 * Attaches a scene through MCP from the given native file fields that Studio must refuse, and returns the fixture,
 * the response and its machine-readable failure.
 */
const attachThroughMcp = Effect.fn('attachThroughMcp')(function* (file?: WireArguments) {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');
  const response = yield* fixture.call('compose_attach_image', { draft_id: draft.id, file, role: 'scene' });
  const failure = yield* attachmentFailureOf(response);

  return { failure, fixture, response };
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

describe('Attachment failure diagnostics', () => {
  it.effect('reports a missing native file input with an actionable code', () => {
    return Effect.gen(function* () {
      const { failure } = yield* attachThroughMcp();
      expect(failure.code).toBe('ATTACHMENT_FILE_INPUT_REQUIRED');
    });
  });

  it.effect('does not recommend retrying a missing file binding', () => {
    return Effect.gen(function* () {
      const { failure } = yield* attachThroughMcp();
      expect(failure.retryable).toBe(false);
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
      const lines = yield* everyLoggedLine;
      expect(Array.join(lines, '\n')).not.toMatch(/test-private|file-scene|oaiusercontent/u);
    });
  });
});

describe('Attachment URL rejection diagnostics', () => {
  it.effect('records only the rejected HTTP hostname', () => {
    return Effect.gen(function* () {
      const { log } = yield* rejectedUrl('https://unknown.example/private-photo?signature=secret');
      expect(log.rejected_url).toMatchObject({ host: 'unknown.example' });
    });
  });

  it.effect('logs a rejected non-HTTP file pointer with its rejection, no host and no download status', () => {
    return Effect.gen(function* () {
      const { failure, log } = yield* rejectedUrl('sediment://file-secret');
      expect([log, failure.rejected_url]).toStrictEqual([
        { code: 'ATTACHMENT_URL_UNSUPPORTED', rejected_url: { rejection: failure.rejected_url?.rejection }, stage: 'file_binding', tool: 'compose_attach_image' },
        { rejection: failure.rejected_url?.rejection },
      ]);
    });
  });

  it.effect('reports why the URL was rejected in the structured failure', () => {
    return Effect.gen(function* () {
      const { failure } = yield* rejectedUrl('https://unknown.example/photo?signature=secret');
      expect(failure.rejected_url?.rejection).toBe('untrusted_host');
    });
  });

  it.effect('keeps signed URL secrets out of the failure response and logs', () => {
    return Effect.gen(function* () {
      const { log, response } = yield* rejectedUrl('https://private:password@unknown.example/private-photo?signature=secret#fragment');
      const summary = yield* summaryText(response);
      const captured = yield* encodeJson({ log, structured: response.structuredContent, summary });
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
