import { assert } from '@effect/vitest';
import { answerAlways, recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Function } from 'effect';

import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';

/**
 * Asserts how many submissions the provider was asked for: every submit call counts, including one interrupted
 * before it was sent.
 */
export const expectSubmissions = (count: number) => {
  return ApplicationFixture.useSync((fixture) => {
    assert.strictEqual(recordedCalls(fixture.generator.submit).length, count);
  });
};

/**
 * How many status checks the provider received.
 */
export const statusChecks = ApplicationFixture.useSync((fixture) => {
  return recordedCalls(fixture.generator.poll).length;
});

/**
 * Makes the provider report every status check as still pending.
 */
export const keepPending = ApplicationFixture.useSync((fixture) => {
  answerAlways(
    fixture.generator.poll,
    Function.constant(
      Effect.succeed(
        ProviderObservationSchema.make({
          status: 'Pending',
        }),
      ),
    ),
  );
});
