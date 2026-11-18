import { describe, it } from '@effect/vitest';
import { strictEqual } from '@effect/vitest/utils';
import { Duration, Effect, Ref } from 'effect';
import { vi } from 'vite-plus/test';

import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import type { TimeSource } from '@/shared/model/ports';

import { generationRef } from './helpers/addresses.ts';

/**
 * Provider status check the polling loop calls.
 */
type Check = Parameters<typeof waitForGeneration>[2]['check'];

/**
 * Provider status of a generation that is still running.
 */
const PENDING = {
  draft_id: 'draft',
  id: 'request',
  polling_url: 'private-poll-url',
  status: 'Pending',
};

/**
 * Generation the polling loop waits for.
 */
const REF = generationRef('draft', 'request');

/**
 * Time port whose every sleep wakes at the given elapsed millisecond.
 */
const wakingAt = (elapsed: Ref.Ref<number>, wakeAt: number): TimeSource => {
  return {
    millis: Ref.get(elapsed),
    sleep: () => {
      return Ref.set(elapsed, wakeAt);
    },
    timestamp: Effect.succeed(''),
  };
};

describe('Polling deadline boundaries', () => {
  it.effect('uses an integer timeout for a fractional remaining budget', () => {
    const check = vi
      .fn<Check>()
      .mockReturnValueOnce(Effect.succeed(PENDING))
      .mockReturnValueOnce(Effect.succeed({ ...PENDING, status: 'Ready' }));

    return Effect.gen(function* () {
      const elapsed = yield* Ref.make(0);
      yield* waitForGeneration(REF, 20, { check, time: wakingAt(elapsed, 19_999.9) });
      strictEqual(Duration.toMillis(check.mock.calls[1][1]), 1);
    });
  });

  it.effect('does not start another check when a timer wakes after the deadline', () => {
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed(PENDING));

    return Effect.gen(function* () {
      const elapsed = yield* Ref.make(0);
      yield* waitForGeneration(REF, 20, { check, time: wakingAt(elapsed, 20_001) });
      strictEqual(check.mock.calls.length, 1);
    });
  });
});
