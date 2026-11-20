import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Server-rendered connection form', () => {
  it.effect('answers a server-rendered connection with 502 when the provider fails', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      fixture.fetch.mockResolvedValue(new Response(null, { status: 503 }));
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });
      expect(response.status).toBe(502);
    });
  });

  it.effect('shows why a key was rejected in the server-rendered form status', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'short' }) });
      const page = yield* responseText(response);
      expect(page).toMatch(/id="status"[^>]*[\s\S]*API key/u);
    });
  });
});
