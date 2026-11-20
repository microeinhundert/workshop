import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * Origin of a site that must not be able to drive Studio forms.
 */
const UNTRUSTED_ORIGIN = 'https://untrusted.example';

describe('HTTP guard responses', () => {
  it.effect('rejects other MCP methods, naming POST as the only one allowed', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/mcp', { requestOrigin: null });
      expect([response.status, response.headers.get('allow')]).toStrictEqual([405, 'POST']);
    });
  });

  it.effect('rejects MCP requests from browser origins', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/mcp')).status).toBe(403);
    });
  });

  it.effect('answers a download method rejection with the methods the route allows', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/download/draft/job');
      expect([response.status, response.headers.get('allow')]).toStrictEqual([405, 'GET, HEAD']);
    });
  });

  it.effect('rejects malformed download paths before accessing storage', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/download/draft')).status).toBe(404);
    });
  });

  it.effect('rejects a cross-site browser request to the MCP endpoint', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/mcp', { body: { id: 1, jsonrpc: '2.0', method: 'tools/list' }, headers: { 'sec-fetch-site': 'cross-site' } });
      expect(response.status).toBe(403);
    });
  });

  it.effect('rejects a cross-origin connection form', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: TEST_KEY }), requestOrigin: UNTRUSTED_ORIGIN });
      expect(response.status).toBe(403);
    });
  });
});
