import { describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath } from '#tests/helpers/addresses.ts';
import { loggedLines } from '#tests/helpers/logs.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { responseBytes, responseText } from '#tests/helpers/worker-requests.ts';

describe('Remix web layer', () => {
  it.effect('answers an unknown path with a plain-text 404', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/unknown/path');
      const text = yield* responseText(response);
      expect([response.status, text]).toStrictEqual([404, 'Not found']);
    });
  });

  it.effect('rejects a malformed forwarded user id as invalid input', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/generations', { user: '../alice' })).status).toBe(400);
    });
  });

  it.effect('rejects a cross-site browser request to the MCP endpoint', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/mcp', { body: { id: 1, jsonrpc: '2.0', method: 'tools/list' }, headers: { 'sec-fetch-site': 'cross-site' } });
      expect(response.status).toBe(403);
    });
  });

  it.effect('serves one byte range of an original download', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('download', ref), { headers: { range: 'bytes=0-9' } });
      const bytes = yield* responseBytes(response);
      expect([response.status, bytes.byteLength, response.headers.get('content-range')]).toStrictEqual([206, 10, expect.stringMatching(/^bytes 0-9\//u)]);
    });
  });

  it.effect('logs each request without its path, ids or query', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* fixture.get(`${generationPath('results', ref)}?secret=query`);

      const infoLines = yield* loggedLines('info');
      const lines = Array.filter(infoLines, String.includes('studio_request'));
      expect(lines).not.toHaveLength(0);
      expect(Array.join(lines, '\n')).not.toMatch(new RegExp(`${ref.draft_id}|${ref.request_id}|secret|/results`, 'u'));
    });
  });
});
