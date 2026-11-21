import { strictEqual } from '@effect/vitest/utils';
import { Effect, Function } from 'effect';

import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';
import { answerAlways, recordedCalls } from '#tests/helpers/scripted-operation.ts';

/**
 * Asserts how many paid submissions the provider received.
 */
export const expectSubmissions = (count: number) => {
  return ApplicationFixture.useSync((fixture) => {
    strictEqual(recordedCalls(fixture.generator.submit).length, count);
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
  answerAlways(fixture.generator.poll, Function.constant(Effect.succeed(ProviderObservationSchema.make({ status: 'Pending' }))));
});
