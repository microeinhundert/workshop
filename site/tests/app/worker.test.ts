import { layer } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { studio } from '#tests/helpers/studio-fixture.ts';
import { encodeJson } from '#tests/helpers/wire.ts';

layer(Layer.empty)('Domain event log of the Worker', (it) => {
  it.effect('logs a generation submission while answering the tool call', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.submitted;
      const logged = yield* encodeJson(vi.spyOn(console, 'info').mock.calls);
      expect(logged).toContain('GenerationSubmitted');
    });
  });
});
