import { layer } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { countOf } from '#tests/helpers/metrics.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { encodeJson } from '#tests/helpers/wire.ts';

/**
 * Attributes of the successful provider submissions; the metric registry is shared by every application in the process.
 */
const SUBMITTED = { operation: 'submit', outcome: 'success' };

layer(Layer.empty)('Domain event log of the Worker', (it) => {
  it.effect('logs a connection change while answering the request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });
      const logged = yield* encodeJson(vi.spyOn(console, 'info').mock.calls);
      expect(logged).toContain('ConnectionChanged');
    });
  });

  it.effect('logs a generation submission while answering the tool call', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.submitted;
      const logged = yield* encodeJson(vi.spyOn(console, 'info').mock.calls);
      expect(logged).toContain('GenerationSubmitted');
    });
  });

  it.effect('counts a successful generation submission on the provider metrics', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const before = yield* countOf('studio_provider_calls', SUBMITTED);
      yield* fixture.submitted;
      const after = yield* countOf('studio_provider_calls', SUBMITTED);
      expect(after).toBe(before + 1);
    });
  });
});
