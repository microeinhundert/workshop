import { assert } from '@effect/vitest';
import { answerAlways, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Function } from 'effect';

import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';

/**
 * Asserts how many submissions the provider ran: a submission counts once its effect has started, including one
 * interrupted while it was in flight, and a submission that was built but never run does not count.
 */
export const expectSubmissions = (count: number) => {
  return ApplicationFixture.useSync((applicationFixture) => {
    assert.strictEqual(recordedCalls(applicationFixture.generator.submit).length, count);
  });
};

/**
 * How many status checks the provider received.
 */
export const statusChecks = ApplicationFixture.useSync((applicationFixture) => {
  return recordedCalls(applicationFixture.generator.poll).length;
});

/**
 * Makes the provider report every status check as still pending.
 */
export const keepPending = ApplicationFixture.useSync((applicationFixture) => {
  answerAlways(
    applicationFixture.generator.poll,
    Function.constant(
      Effect.succeed(
        ProviderObservationSchema.make({
          status: 'Pending',
        }),
      ),
    ),
  );
});
