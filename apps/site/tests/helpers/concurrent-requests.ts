import { Effect } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * Runs requests at once on the live clock. Requests of one isolate wait for shared work, such as the codec permit, by
 * checking for it on their own timers, so concurrent requests advance only while real time passes.
 */
export const concurrently = <Value, Failure, Requirements>(requests: readonly Effect.Effect<Value, Failure, Requirements>[]) => {
  return TestClock.withLive(
    Effect.all(requests, {
      concurrency: 'unbounded',
    }),
  );
};
