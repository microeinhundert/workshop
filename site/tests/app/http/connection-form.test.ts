import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { studio } from '#tests/helpers/studio-fixture.ts';
import { responseText } from '#tests/helpers/worker-requests.ts';

describe('Server-rendered connection form', () => {
  it.effect('keeps the upstream failure status on a server-rendered connection error', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      fixture.fetch.mockResolvedValue(new Response(null, { status: 503 }));
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });
      expect(response.status).toBe(502);
    });
  });

  it.effect('preserves actionable connection errors in the server-rendered form', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'short' }) });
      const page = yield* responseText(response);
      expect(page).toMatch(/id="status"[^>]*[\s\S]*API key/u);
    });
  });
});
