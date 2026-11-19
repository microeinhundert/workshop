import { describe, it } from '@effect/vitest';
import { Array, Effect, Schema, String } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { expect, vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { everyLoggedLine, loggedLines } from '#tests/helpers/logs.ts';
import { errorAnswer } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { createApplication } from '@/app/worker';

/**
 * Fields of the structured error log the diagnostics test inspects.
 */
const ErrorLog = Schema.Struct({
  annotations: Schema.Struct({ error_type: Schema.String, method: Schema.String, request_id: Schema.String, route: Schema.String }),
  message: Schema.Literal('studio_request_defect'),
});

/**
 * The error lines of a crashed HTTP request: exactly one structured defect report.
 */
const decodeErrorLines = Schema.decodeUnknownEffect(Schema.Tuple([Schema.fromJsonString(ErrorLog)]));

/**
 * Fields of the structured error log a defective tool call writes: the only error line, with the tool's name.
 */
const ToolErrorLog = Schema.Struct({
  annotations: Schema.Struct({ error_type: Schema.Literal('TypeError'), request_id: Schema.String, tool: Schema.Literal('compose_create') }),
  message: Schema.Literal('studio_request_defect'),
});

/**
 * The error lines of a defective tool call: exactly one structured defect report.
 */
const decodeToolErrorLines = Schema.decodeUnknownEffect(Schema.Tuple([Schema.fromJsonString(ToolErrorLog)]));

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

describe('Defect diagnostics', () => {
  it.effect('reports an MCP tool defect without its message or stack and correlates the error result', () => {
    return Effect.gen(function* () {
      vi.spyOn(console, 'error').mockReturnValue(undefined);
      const fixture = yield* studio({ random: SecureRandom.make(failingRandomBytes) });
      const failure = yield* fixture.toolError('compose_create');
      const [record] = yield* Effect.flatMap(loggedLines('error'), decodeToolErrorLines);
      const lines = yield* everyLoggedLine;
      expect(failure.message).toContain(record.annotations.request_id);
      expect(Array.join(lines, '\n')).not.toMatch(/secret|private\.example|defect-response/u);
    });
  });

  it.effect('logs a sanitized cause and correlates the safe 500 response', () => {
    return Effect.gen(function* () {
      vi.spyOn(console, 'error').mockReturnValue(undefined);
      const response = yield* crashingConnectionRequest;
      const lines = yield* loggedLines('error');
      const [record] = yield* decodeErrorLines(lines);
      expect(record.annotations.request_id).toBe(response.headers.get('x-request-id'));
      expect(record.annotations.error_type).toBe('TypeError');
      expect(record.annotations.route).toBe('/actions/connection');
      expect(Array.join(lines, '\n')).not.toMatch(/secret|private\.example|key/u);
    });
  });

  it.effect('answers a defect with an opaque JSON error body carrying only its request id', () => {
    return Effect.gen(function* () {
      vi.spyOn(console, 'error').mockReturnValue(undefined);
      const response = yield* crashingConnectionRequest;
      const answer = yield* errorAnswer(response);
      expect(answer).toStrictEqual({ body: { error: 'Studio request failed', request_id: response.headers.get('x-request-id') }, status: 500 });
    });
  });
});
