import { describe, it } from '@effect/vitest';
import { Array, Effect, Metric, Option, Record, Redacted, Schema, String } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { expect, vi } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { everyLoggedLine, loggedLines } from '#tests/helpers/logs.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { createApplication } from '@/app/worker';
import { measuredKeyVerifier } from '@/features/connections/lib/measured-key-verifier';
import type { KeyVerifier } from '@/features/connections/model/ports';
import { measureToolCall } from '@/shared/lib/observability';
import { OperationError } from '@/shared/model/errors';

/**
 * A provider key check that fails.
 */
const REJECTING_PROVIDER: KeyVerifier = {
  verify: () => {
    return Effect.fail(OperationError.make({ message: 'Rejected key' }));
  },
};

/**
 * Whether two metric attribute sets are equal.
 */
const isSameAttributes = Record.makeEquivalence(String.Equivalence);

/**
 * The state of the counter with the given name and attributes, read from the current metric registry.
 */
const counted = Effect.fn('counted')(function* (name: string, attributes: Record.ReadonlyRecord<string, string>) {
  const snapshots = yield* Metric.snapshot;

  const match = Array.findFirst(snapshots, (snapshot) => {
    return snapshot.id === name && snapshot.type === 'Counter' && isSameAttributes(snapshot.attributes ?? {}, attributes);
  });

  return Option.map(match, (snapshot) => {
    return snapshot.state;
  });
});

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

describe('Studio metrics', () => {
  it.effect('counts tool calls by tool and outcome', () => {
    return Effect.gen(function* () {
      yield* measureToolCall('compose_create', Effect.void);
      yield* Effect.flip(measureToolCall('compose_create', Effect.fail('rejected')));
      const succeeded = yield* counted('studio_tool_calls', { outcome: 'success', tool: 'compose_create' });
      const failed = yield* counted('studio_tool_calls', { outcome: 'failure', tool: 'compose_create' });
      expect([succeeded, failed]).toStrictEqual([Option.some({ count: 1, incremental: true }), Option.some({ count: 1, incremental: true })]);
    });
  });

  it.effect('counts provider calls by operation and outcome', () => {
    return Effect.gen(function* () {
      yield* Effect.flip(measuredKeyVerifier(REJECTING_PROVIDER).verify(Redacted.make('key')));
      const failed = yield* counted('studio_provider_calls', { operation: 'verify', outcome: 'failure' });
      expect(failed).toStrictEqual(Option.some({ count: 1, incremental: true }));
    });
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
      expect(Array.join(lines, '\n')).not.toMatch(/secret|private\.example|observability/u);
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
});
