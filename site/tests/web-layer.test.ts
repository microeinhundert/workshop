import { describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { generationPath } from './helpers/addresses.ts';
import { studio } from './helpers/studio.ts';
import { responseBytes, responseText } from './helpers/transport.ts';
import { encodeJson } from './helpers/wire.ts';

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

      const lines = Array.filter(Array.flatten(vi.spyOn(console, 'info').mock.calls), (line) => {
        return String.includes('studio_request')(line);
      });

      const logged = yield* encodeJson(lines);
      expect(lines).not.toHaveLength(0);
      expect(logged).not.toMatch(new RegExp(`${ref.draft_id}|${ref.request_id}|secret|/results`, 'u'));
    });
  });
});
