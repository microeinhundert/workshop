import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Clock, Duration, Effect, Option, Ref } from 'effect';

import { MAX_POLL_WAIT } from '#src/features/generations/model/polling-policy.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { controlledClock } from '#tests/helpers/controlled-clock.ts';
import { keepPending, statusChecks } from '#tests/helpers/provider-probes.ts';

/**
 * Clock whose every sleep wakes at the given elapsed millisecond.
 */
const wakingAt = (wakeAt: number) => {
  return Effect.map(Ref.make(0), (elapsed) => {
    return controlledClock({
      now: Ref.get(elapsed),
      nowUnsafe: () => {
        return Ref.getUnsafe(elapsed);
      },
      sleep: () => {
        return Ref.set(elapsed, wakeAt);
      },
    });
  });
};

/**
 * Submits a generation that stays pending and waits the longest window for it on a clock whose every sleep wakes at
 * the given elapsed millisecond.
 */
const waitWakingAt = Effect.fn('waitWakingAt')(function* (wakeAt: number) {
  const { app, ref } = yield* submitted;
  yield* keepPending;
  const clock = yield* wakingAt(wakeAt);

  return yield* app
    .waitForGeneration({
      ...ref,
      waitSeconds: Duration.toSeconds(MAX_POLL_WAIT),
    })
    .pipe(Effect.provideService(Clock.Clock, clock));
});

layer(applicationLayer, {
  buildPerTest: true,
})('Generation polling deadline boundaries', (it) => {
  it.effect('uses an integer timeout for a fractional remaining budget', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;

      yield* waitWakingAt(19_999.9);

      const secondCheck = yield* Effect.fromOption(Array.get(recordedCalls(applicationFixture.generator.poll), 1));
      assertSome(Option.map(Option.fromUndefinedOr(secondCheck[2]), Duration.toMillis), 1);
    });
  });

  it.effect('does not start another check when a timer wakes after the deadline', () => {
    return Effect.gen(function* () {
      yield* waitWakingAt(20_001);

      const checks = yield* statusChecks;
      assert.strictEqual(checks, 1);
    });
  });
});
