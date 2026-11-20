import { strictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { ProviderObservationSchema } from '@/features/generations/model/provider-outcome';

import { ApplicationFixture } from './application-fixture.ts';

/**
 * Asserts how many paid submissions the provider received.
 */
export const expectSubmissions = (count: number) => {
  return ApplicationFixture.useSync((fixture) => {
    strictEqual(fixture.generator.submit.mock.calls.length, count);
  });
};

/**
 * How many status checks the provider received.
 */
export const statusChecks = ApplicationFixture.useSync((fixture) => {
  return fixture.generator.poll.mock.calls.length;
});

/**
 * Makes the provider report every status check as still pending.
 */
export const keepPending = ApplicationFixture.useSync((fixture) => {
  fixture.generator.poll.mockReturnValue(Effect.succeed(ProviderObservationSchema.make({ status: 'Pending' })));
});
