import { describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { withFreshMetrics } from '@microeinhundert/test-kit/features/logs/lib/metric-registry.ts';
import { counted } from '@microeinhundert/test-kit/features/logs/lib/metrics.ts';
import { Effect, Redacted } from 'effect';

import { measuredKeyVerifier } from '#src/features/connections/lib/measured-key-verifier.ts';
import type { KeyVerifier } from '#src/features/connections/model/key-verification.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * A provider key check that fails.
 */
const REJECTING_PROVIDER: KeyVerifier = {
  verify: () => {
    return Effect.fail(
      OperationError.make({
        message: 'Rejected key',
      }),
    );
  },
};

describe('Measured key verifier', () => {
  it.effect('counts provider calls by operation and outcome', () => {
    return Effect.gen(function* () {
      yield* Effect.flip(measuredKeyVerifier(REJECTING_PROVIDER).verify(Redacted.make('key')));

      const failed = yield* counted('studio_provider_calls', {
        operation: 'verify',
        outcome: 'failure',
      });

      assertSome(failed, {
        count: 1,
        incremental: true,
      });
    }).pipe(withFreshMetrics);
  });
});
