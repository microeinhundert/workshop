import { describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { LookupTable } from '@microeinhundert/effect-kit';
import { counted, withFreshMetrics } from '@microeinhundert/test-kit';
import { Duration, Effect, Redacted, Tuple } from 'effect';

import { DEFAULT_RESOLUTION } from '#src/features/drafts/model/resolution.ts';
import { measuredGenerator } from '#src/features/generations/lib/measured-generator.ts';
import type { ImageGenerator } from '#src/features/generations/model/image-generator.ts';
import { POLL_REQUEST_TIMEOUT } from '#src/features/generations/model/polling-policy.ts';
import { BflPollingUrlSchema } from '#src/features/generations/model/provider-outcome.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * A provider call that fails.
 */
const rejected = () => {
  return Effect.fail(
    OperationError.make({
      message: 'Rejected request',
    }),
  );
};

/**
 * An image provider whose every call fails.
 */
const REJECTING_PROVIDER: ImageGenerator = {
  download: rejected,
  poll: rejected,
  submit: rejected,
};

/**
 * One call of each operation on the measured image provider, its result discarded.
 */
const CALLS = LookupTable.make({
  download: Effect.asVoid(measuredGenerator(REJECTING_PROVIDER).download('https://provider.example/result.png', Duration.zero)),
  poll: Effect.asVoid(measuredGenerator(REJECTING_PROVIDER).poll(BflPollingUrlSchema.make('https://provider.example/poll'), Redacted.make('key'), POLL_REQUEST_TIMEOUT)),
  submit: Effect.asVoid(
    measuredGenerator(REJECTING_PROVIDER).submit(
      {
        boundingBoxes: [],
        images: {},
        prompt: 'A portrait',
        resolution: DEFAULT_RESOLUTION,
      },
      Redacted.make('key'),
    ),
  ),
});

describe('Measured image provider', () => {
  it.effect.each(
    Tuple.make(
      {
        operation: 'download',
      },
      {
        operation: 'poll',
      },
      {
        operation: 'submit',
      },
    ),
  )('counts a failed $operation call under its operation', ({ operation }) => {
    return Effect.gen(function* () {
      yield* Effect.flip(CALLS.get(operation));

      const failed = yield* counted('studio_provider_calls', {
        operation,
        outcome: 'failure',
      });

      assertSome(failed, {
        count: 1,
        incremental: true,
      });
    }).pipe(withFreshMetrics);
  });
});
