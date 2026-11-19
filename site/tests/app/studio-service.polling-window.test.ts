import { describe, layer } from '@effect/vitest';
import { deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Clock, Duration, Effect, Number, Option, Ref, Schema } from 'effect';

import { completed, submitted } from '#tests/helpers/application-scenarios.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application.ts';
import { controlledClock } from '#tests/helpers/controlled-clock.ts';
import { expectSubmissions, keepPending, statusChecks } from '#tests/helpers/provider-probes.ts';
import { CompositionService } from '@/app/studio-service';
import { AcceptedSubmissionSchema, ProviderObservationSchema } from '@/features/generations/model/provider-outcome';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Provider statuses after which another check cannot change the outcome.
 */
const TerminalStatus = Schema.Literals(['Error', 'Failed', 'Request Moderated', 'Content Moderated', 'Task not found']);

/**
 * Clock whose sleeps advance the elapsed time by their duration and record it.
 */
const advancingClock = (elapsed: Ref.Ref<number>, sleeps: Ref.Ref<readonly number[]>) => {
  return controlledClock({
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
 * Clock whose every sleep wakes at the given elapsed millisecond.
 */
const wakingAt = (elapsed: Ref.Ref<number>, wakeAt: number) => {
  return controlledClock({
    now: Ref.get(elapsed),
    nowUnsafe: () => {
      return Ref.getUnsafe(elapsed);
    },
    sleep: () => {
      return Ref.set(elapsed, wakeAt);
    },
  });
};

/**
 * Waits the given number of seconds for a generation on an advancing clock, and returns the response with the
 * clock's elapsed time and sleeps.
 */
const waitOnAdvancingClock = Effect.fn('waitOnAdvancingClock')(function* (ref: GenerationRef, seconds: number) {
  const app = yield* CompositionService;
  const elapsed = yield* Ref.make(0);
  const sleeps = yield* Ref.make<readonly number[]>([]);
  const response = yield* app.waitForGeneration(ref, seconds).pipe(Effect.provideService(Clock.Clock, advancingClock(elapsed, sleeps)));

  return { elapsed: yield* Ref.get(elapsed), response, sleeps: yield* Ref.get(sleeps) };
});

/**
 * Submits a generation and waits for it on an advancing clock.
 */
const waitForSubmitted = Effect.fn('waitForSubmitted')(function* (seconds: number) {
  const { ref } = yield* submitted;

  return yield* waitOnAdvancingClock(ref, seconds);
});

/**
 * Makes the provider report the given statuses for the next status checks, in order.
 */
const reportStatuses = (statuses: readonly ('Generating' | 'Pending' | 'Reasoning')[]) => {
  return ApplicationFixture.useSync((fixture) => {
    for (const status of statuses) {
      fixture.generator.poll.mockReturnValueOnce(Effect.succeed(ProviderObservationSchema.make({ status })));
    }
  });
};

/**
 * Makes the provider delete the generation during its next status check and report it as still pending.
 */
const deleteDuringStatusCheck = Effect.fn('deleteDuringStatusCheck')(function* (ref: GenerationRef) {
  const fixture = yield* ApplicationFixture;

  const deletion = yield* detached((app) => {
    return app.deleteGeneration(ref);
  });

  fixture.generator.poll.mockReturnValueOnce(Effect.andThen(Effect.orDie(deletion), Effect.succeed(ProviderObservationSchema.make({ status: 'Pending' }))));
});

// Every case runs on its own application fixture.
layer(applicationLayer, { buildPerTest: true })((it) => {
  describe('Bounded polling waits', () => {
    it.effect('spaces status checks by two seconds', () => {
      return Effect.gen(function* () {
        yield* keepPending;
        const { sleeps } = yield* waitForSubmitted(5);
        deepStrictEqual(sleeps, [2000, 2000]);
      });
    });

    it.effect('returns once no further check fits in the wait window', () => {
      return Effect.gen(function* () {
        yield* keepPending;
        const { elapsed } = yield* waitForSubmitted(5);
        strictEqual(elapsed, 4000);
      });
    });

    it.effect('tells the client to continue when the wait window closes before completion', () => {
      return Effect.gen(function* () {
        yield* keepPending;
        const { response } = yield* waitForSubmitted(5);
        strictEqual(response.polling.continue_polling, true);
      });
    });

    it.effect('continues through reasoning and generating states to the stored result', () => {
      return Effect.gen(function* () {
        yield* reportStatuses(['Reasoning', 'Generating']);
        const { response } = yield* waitForSubmitted(20);
        strictEqual(response.status, 'Ready');
      });
    });

    it.effect('continues the same saved request across wait windows', () => {
      return Effect.gen(function* () {
        const { ref } = yield* submitted;
        yield* reportStatuses(['Pending', 'Pending']);
        yield* waitOnAdvancingClock(ref, 2);
        const { response } = yield* waitOnAdvancingClock(ref, 20);
        deepStrictEqual([response.request_id, response.status], [ref.request_id, 'Ready']);
      });
    });

    it.effect('does not wait for a generation without a polling URL', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.submit.mockReturnValue(Effect.succeed(AcceptedSubmissionSchema.make({ bfl_id: 'test-job', polling_url: '' })));
        const { response, sleeps } = yield* waitForSubmitted(20);
        deepStrictEqual([response.polling.continue_polling, sleeps], [false, []]);
      });
    });

    it.effect.prop('stops after the first check of a terminal status', { status: TerminalStatus }, ({ status }) => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.poll.mockClear().mockReturnValue(Effect.succeed(ProviderObservationSchema.make({ status })));
        yield* waitForSubmitted(20);
        const checks = yield* statusChecks;
        strictEqual(checks, 1);
      });
    });

    it.effect('preserves the provider failure message', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.poll.mockReturnValue(Effect.succeed(ProviderObservationSchema.make({ details: Option.some({ error: 'Provider task failed' }), status: 'Error' })));
        const { response } = yield* waitForSubmitted(20);
        deepStrictEqual(response, { ...response, error: Option.some('Provider task failed') });
      });
    });

    it.effect('does not repeat paid generation while waiting', () => {
      return Effect.gen(function* () {
        yield* keepPending;
        yield* waitForSubmitted(5);
        yield* expectSubmissions(1);
      });
    });

    it.effect('returns a stored completion without waiting or contacting BFL', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        const { ref } = yield* completed;
        fixture.generator.poll.mockClear();
        const { sleeps } = yield* waitOnAdvancingClock(ref, 20);
        const checks = yield* statusChecks;
        deepStrictEqual([sleeps, checks], [[], 0]);
      });
    });

    it.effect('stops when the generation is deleted while waiting', () => {
      return Effect.gen(function* () {
        const { ref } = yield* submitted;
        yield* reportStatuses(['Pending']);
        yield* deleteDuringStatusCheck(ref);
        const failure = yield* Effect.flip(waitOnAdvancingClock(ref, 20));
        strictEqual(failure._tag, 'NotFoundError');
      });
    });
  });

  describe('Polling deadline boundaries', () => {
    it.effect('uses an integer timeout for a fractional remaining budget', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* submitted;
        const fixture = yield* ApplicationFixture;
        yield* reportStatuses(['Pending']);
        const elapsed = yield* Ref.make(0);
        yield* app.waitForGeneration(ref, 20).pipe(Effect.provideService(Clock.Clock, wakingAt(elapsed, 19_999.9)));
        const secondCheck = yield* Effect.fromOption(Array.get(fixture.generator.poll.mock.calls, 1));
        deepStrictEqual(Option.map(Option.fromUndefinedOr(secondCheck[2]), Duration.toMillis), Option.some(1));
      });
    });

    it.effect('does not start another check when a timer wakes after the deadline', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* submitted;
        yield* keepPending;
        const elapsed = yield* Ref.make(0);
        yield* app.waitForGeneration(ref, 20).pipe(Effect.provideService(Clock.Clock, wakingAt(elapsed, 20_001)));
        const checks = yield* statusChecks;
        strictEqual(checks, 1);
      });
    });
  });
});
