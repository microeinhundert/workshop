import { describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Effect, Redacted } from 'effect';

import { withFreshMetrics } from '#tests/helpers/metric-registry.ts';
import { counted } from '#tests/helpers/metrics.ts';
import { DEFAULT_RESOLUTION } from '@/features/drafts/model/resolution';
import { measuredGenerator } from '@/features/generations/lib/measured-generator';
import type { ImageGenerator } from '@/features/generations/model/image-generator';
import { OperationError } from '@/shared/model/studio-failures';

/**
 * A provider call that fails.
 */
const rejected = () => {
  return Effect.fail(OperationError.make({ message: 'Rejected request' }));
};

/**
 * An image provider whose every call fails.
 */
const REJECTING_PROVIDER: ImageGenerator = { download: rejected, poll: rejected, submit: rejected };

/**
 * One call of each operation on the measured image provider, its result discarded.
 */
const CALLS = {
  download: Effect.asVoid(measuredGenerator(REJECTING_PROVIDER).download('https://provider.example/result.png')),
  poll: Effect.asVoid(measuredGenerator(REJECTING_PROVIDER).poll('https://provider.example/poll', Redacted.make('key'))),
  submit: Effect.asVoid(measuredGenerator(REJECTING_PROVIDER).submit({ images: {}, prompt: 'A portrait', resolution: DEFAULT_RESOLUTION }, Redacted.make('key'))),
};

describe('Measured image provider', () => {
  it.effect.each([{ operation: 'download' }, { operation: 'poll' }, { operation: 'submit' }] as const)('counts a failed $operation call under its operation', ({ operation }) => {
    return Effect.gen(function* () {
      yield* Effect.flip(CALLS[operation]);

      const failed = yield* counted('studio_provider_calls', { operation, outcome: 'failure' });

      assertSome(failed, { count: 1, incremental: true });
    }).pipe(withFreshMetrics);
  });
});
