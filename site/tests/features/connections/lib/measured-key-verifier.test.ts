import { describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Effect, Redacted } from 'effect';

import { withFreshMetrics } from '#tests/helpers/metric-registry.ts';
import { counted } from '#tests/helpers/metrics.ts';
import { measuredKeyVerifier } from '@/features/connections/lib/measured-key-verifier';
import type { KeyVerifier } from '@/features/connections/model/key-verification';
import { OperationError } from '@/shared/model/studio-failures';

/**
 * A provider key check that fails.
 */
const REJECTING_PROVIDER: KeyVerifier = {
  verify: () => {
    return Effect.fail(OperationError.make({ message: 'Rejected key' }));
  },
};

describe('Measured key verifier', () => {
  it.effect('counts provider calls by operation and outcome', () => {
    return Effect.gen(function* () {
      yield* Effect.flip(measuredKeyVerifier(REJECTING_PROVIDER).verify(Redacted.make('key')));

      const failed = yield* counted('studio_provider_calls', { operation: 'verify', outcome: 'failure' });

      assertSome(failed, { count: 1, incremental: true });
    }).pipe(withFreshMetrics);
  });
});
