import { assert, describe, it } from '@effect/vitest';
import { createRequests } from '@microeinhundert/test-kit';
import { Array, Duration, Effect } from 'effect';

import { settlesWithin } from '#tests/helpers/request-end.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The bindings of a Worker that names a Sentry project the test's `fetch` stub does not serve, so every export fails.
 */
const WITH_DSN = {
  SENTRY_DSN: 'https://0123456789abcdef0123456789abcdef@o1.ingest.de.sentry.io/4507',
};

describe('Telemetry export', () => {
  it.live('exports the request span before the end of the request settles, and answers when Sentry fails', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        bindings: WITH_DSN,
      });

      const response = yield* fixture.get('/');
      yield* Effect.promise(() => {
        return response.text();
      });

      const isSettled = yield* settlesWithin(fixture, Duration.seconds(5));
      const exports = createRequests(fixture.fetch)('/api/4507/integration/otlp/v1/traces');
      assert.deepStrictEqual([response.status, isSettled, Array.isReadonlyArrayNonEmpty(exports)], [200, true, true]);
    });
  });

  it.live('reaches no Sentry endpoint without a DSN', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/');
      yield* Effect.promise(() => {
        return response.text();
      });

      yield* settlesWithin(fixture, Duration.seconds(5));
      assert.deepStrictEqual([response.status, createRequests(fixture.fetch)('sentry.io')], [200, []]);
    });
  });
});
