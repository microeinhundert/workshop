import { assert, describe, it } from '@effect/vitest';
import { countOf } from '@microeinhundert/test-kit/features/logs/lib/metrics.ts';
import { encodeJson } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Effect, Metric } from 'effect';
import { UrlParams } from 'effect/http';

import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Attributes of the successful provider submissions.
 */
const SUBMITTED = {
  operation: 'submit',
  outcome: 'success',
};

describe('Domain event log of the Worker', () => {
  it.effect('logs a connection change while answering the request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.request('/actions/connection', {
        body: UrlParams.fromInput({
          key: 'mock-valid-key',
        }),
      });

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
