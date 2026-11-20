import { assert, describe, it } from '@effect/vitest';
import { Effect, Metric } from 'effect';

import { countOf } from '#tests/helpers/metrics.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { encodeJson } from '#tests/helpers/wire.ts';

/**
 * Attributes of the successful provider submissions.
 */
const SUBMITTED = { operation: 'submit', outcome: 'success' };

describe('Domain event log of the Worker', () => {
  it.effect('logs a connection change while answering the request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });

      const lines = yield* fixture.loggedLines('info');
      const logged = yield* encodeJson(lines);
      assert.include(logged, 'ConnectionChanged');
    });
  });

  it.effect('logs a generation submission while answering the tool call', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.submitted;

      const lines = yield* fixture.loggedLines('info');
      const logged = yield* encodeJson(lines);
      assert.include(logged, 'GenerationSubmitted');
    });
  });

  it.effect('counts a successful generation submission on the provider metrics', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.submitted;

      const submissions = yield* countOf('studio_provider_calls', SUBMITTED).pipe(Effect.provideService(Metric.MetricRegistry, fixture.metrics));
      assert.strictEqual(submissions, 1);
    });
  });
});
