import { describe, it } from '@effect/vitest';
import { deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Clock, Duration, Effect, Number, Ref, Schema, Struct } from 'effect';
import { vi } from 'vite-plus/test';

import { waitForGeneration } from '@/features/generations/lib/generation-polling';

import { generationRef } from './helpers/addresses.ts';
import { testClock } from './helpers/clock.ts';

/**
 * Provider status check the polling loop calls.
 */
type Check = Parameters<typeof waitForGeneration<never>>[2];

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
 * Provider statuses after which another check cannot change the outcome.
 */
const TerminalStatus = Schema.Literals(['Error', 'Failed', 'Request Moderated', 'Content Moderated', 'Task not found']);

/**
 * Clock whose sleeps advance the elapsed time by their duration and record it.
 */
const advancingClock = (elapsed: Ref.Ref<number>, sleeps: Ref.Ref<readonly number[]>) => {
  return testClock({
    now: Ref.get(elapsed),
    nowUnsafe: () => {
      return Ref.getUnsafe(elapsed);
    },
    sleep: (duration) => {
      const millis = Duration.toMillis(duration);

      return Effect.andThen(Ref.update(elapsed, Number.sum(millis)), Ref.update(sleeps, Array.append(millis)));
    },
  });
};

/**
 * Waits the given number of seconds for a generation on an advancing clock, and returns the response with the
 * clock's elapsed time and sleeps.
 */
const waitOnAdvancingClock = Effect.fn('waitOnAdvancingClock')(function* (seconds: number, check: Check) {
  const elapsed = yield* Ref.make(0);
  const sleeps = yield* Ref.make<readonly number[]>([]);
  const response = yield* waitForGeneration(REF, seconds, check).pipe(Effect.provideService(Clock.Clock, advancingClock(elapsed, sleeps)));

  return { elapsed: yield* Ref.get(elapsed), response, sleeps: yield* Ref.get(sleeps) };
});

/**
 * Clock whose every sleep wakes at the given elapsed millisecond.
 */
const wakingAt = (elapsed: Ref.Ref<number>, wakeAt: number) => {
  return testClock({
    now: Ref.get(elapsed),
    nowUnsafe: () => {
      return Ref.getUnsafe(elapsed);
    },
    sleep: () => {
      return Ref.set(elapsed, wakeAt);
    },
  });
};

describe('Bounded polling waits', () => {
  it.effect('spaces status checks by two seconds', () => {
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed(PENDING));

    return Effect.gen(function* () {
      const { sleeps } = yield* waitOnAdvancingClock(5, check);
      deepStrictEqual(sleeps, [2000, 2000]);
    });
  });

  it.effect('returns once no further check fits in the wait window', () => {
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed(PENDING));

    return Effect.gen(function* () {
      const { elapsed } = yield* waitOnAdvancingClock(5, check);
      strictEqual(elapsed, 4000);
    });
  });

  it.effect('tells the client to continue when the wait window closes before completion', () => {
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed(PENDING));

    return Effect.gen(function* () {
      const { response } = yield* waitOnAdvancingClock(5, check);
      strictEqual(response.polling.continue_polling, true);
    });
  });

  it.effect('continues through reasoning and generating states', () => {
    const check = vi
      .fn<Check>()
      .mockReturnValueOnce(Effect.succeed({ ...PENDING, status: 'Reasoning' }))
      .mockReturnValueOnce(Effect.succeed({ ...PENDING, status: 'Generating' }))
      .mockReturnValue(Effect.succeed({ ...PENDING, status: 'Ready' }));

    return Effect.gen(function* () {
      const { response } = yield* waitOnAdvancingClock(20, check);
      strictEqual(response.status, 'Ready');
    });
  });

  it.effect('does not wait for a generation without a polling URL', () => {
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed(Struct.omit(PENDING, ['polling_url'])));

    return Effect.gen(function* () {
      const { response, sleeps } = yield* waitOnAdvancingClock(20, check);
      deepStrictEqual([response.polling.continue_polling, sleeps], [false, []]);
    });
  });

  it.effect.prop('stops after the first check of a terminal status', { status: TerminalStatus }, ({ status }) => {
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed({ ...PENDING, status }));

    return Effect.gen(function* () {
      yield* waitOnAdvancingClock(20, check);
      strictEqual(check.mock.calls.length, 1);
    });
  });
});

describe('Polling deadline boundaries', () => {
  it.effect('uses an integer timeout for a fractional remaining budget', () => {
    const check = vi
      .fn<Check>()
      .mockReturnValueOnce(Effect.succeed(PENDING))
      .mockReturnValueOnce(Effect.succeed({ ...PENDING, status: 'Ready' }));

    return Effect.gen(function* () {
      const elapsed = yield* Ref.make(0);
      yield* waitForGeneration(REF, 20, check).pipe(Effect.provideService(Clock.Clock, wakingAt(elapsed, 19_999.9)));
      const [, timeout] = yield* Effect.fromOption(Array.get(check.mock.calls, 1));
      strictEqual(Duration.toMillis(timeout), 1);
    });
  });

  it.effect('does not start another check when a timer wakes after the deadline', () => {
    const check = vi.fn<Check>().mockReturnValue(Effect.succeed(PENDING));

    return Effect.gen(function* () {
      const elapsed = yield* Ref.make(0);
      yield* waitForGeneration(REF, 20, check).pipe(Effect.provideService(Clock.Clock, wakingAt(elapsed, 20_001)));
      strictEqual(check.mock.calls.length, 1);
    });
  });
});
