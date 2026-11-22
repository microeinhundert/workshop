import { assert, describe, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext, forgetCalls, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Clock, Duration, Effect, Function, Number, Option, Ref, Schema } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { AcceptedSubmissionSchema, ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { completed, submitted } from '#tests/helpers/application-scenarios.ts';
import { controlledClock } from '#tests/helpers/controlled-clock.ts';
import { expectSubmissions, keepPending, statusChecks } from '#tests/helpers/provider-probes.ts';

/**
 * Provider statuses after which another check cannot change the outcome.
 */
const TerminalStatus = Schema.Literals(['Error', 'Failed', 'Request Moderated', 'Content Moderated', 'Task not found']);

/**
 * One case per terminal status. The statuses are few, so every one is checked once instead of sampling them.
 */
const TERMINAL_CASES = Array.map(TerminalStatus.literals, (status) => {
  return {
    status,
  };
});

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
  const app = yield* StudioService;
  const elapsed = yield* Ref.make(0);
  const sleeps = yield* Ref.make<readonly number[]>([]);
  const response = yield* app.waitForGeneration(ref, seconds).pipe(Effect.provideService(Clock.Clock, advancingClock(elapsed, sleeps)));

  return {
    elapsed: yield* Ref.get(elapsed),
    response,
    sleeps: yield* Ref.get(sleeps),
  };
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
      answerNext(
        fixture.generator.poll,
        Function.constant(
          Effect.succeed(
            ProviderObservationSchema.make({
              status,
            }),
          ),
        ),
      );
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

  answerNext(
    fixture.generator.poll,
    Function.constant(
      Effect.andThen(
        Effect.orDie(deletion),
        Effect.succeed(
          ProviderObservationSchema.make({
            status: 'Pending',
          }),
        ),
      ),
    ),
  );
});

layer(applicationLayer, {
  buildPerTest: true,
})('Generation polling window', (it) => {
  describe('Bounded polling waits', () => {
    it.effect('spaces status checks by two seconds', () => {
      return Effect.gen(function* () {
        yield* keepPending;

        const { sleeps } = yield* waitForSubmitted(5);

        assert.deepStrictEqual(sleeps, [2000, 2000]);
      });
    });

    it.effect('returns once no further check fits in the wait window', () => {
      return Effect.gen(function* () {
        yield* keepPending;

        const { elapsed } = yield* waitForSubmitted(5);

        assert.strictEqual(elapsed, 4000);
      });
    });

    it.effect('tells the client to continue when the wait window closes before completion', () => {
      return Effect.gen(function* () {
        yield* keepPending;

        const { response } = yield* waitForSubmitted(5);

        assert.isTrue(response.polling.continuePolling);
      });
    });

    it.effect('continues through reasoning and generating states to the stored result', () => {
      return Effect.gen(function* () {
        yield* reportStatuses(['Reasoning', 'Generating']);

        const { response } = yield* waitForSubmitted(20);

        assert.strictEqual(response.status, 'Ready');
      });
    });

    it.effect('continues the same saved request across wait windows', () => {
      return Effect.gen(function* () {
        const { ref } = yield* submitted;
        yield* reportStatuses(['Pending', 'Pending']);

        yield* waitOnAdvancingClock(ref, 2);
        const { response } = yield* waitOnAdvancingClock(ref, 20);

        assert.strictEqual(response.requestId, ref.requestId);
        assert.strictEqual(response.status, 'Ready');
      });
    });

    it.effect('does not wait for a generation without a polling URL', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        answerAlways(
          fixture.generator.submit,
          Function.constant(
            Effect.succeed(
              AcceptedSubmissionSchema.make({
                bflId: 'test-job',
                pollingUrl: '',
              }),
            ),
          ),
        );

        const { response, sleeps } = yield* waitForSubmitted(20);

        assert.isFalse(response.polling.continuePolling);
        assert.deepStrictEqual(sleeps, []);
      });
    });

    it.effect.each(TERMINAL_CASES)('stops after the first check of the terminal status $status', ({ status }) => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        forgetCalls(fixture.generator.poll);
        answerAlways(
          fixture.generator.poll,
          Function.constant(
            Effect.succeed(
              ProviderObservationSchema.make({
                status,
              }),
            ),
          ),
        );

        yield* waitForSubmitted(20);

        const checks = yield* statusChecks;
        assert.strictEqual(checks, 1);
      });
    });

    it.effect('preserves the provider failure message', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        answerAlways(
          fixture.generator.poll,
          Function.constant(
            Effect.succeed(
              ProviderObservationSchema.make({
                details: Option.some({
                  error: 'Provider task failed',
                }),
                status: 'Error',
              }),
            ),
          ),
        );

        const { response } = yield* waitForSubmitted(20);

        assert.deepInclude(response, {
          error: Option.some('Provider task failed'),
        });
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
        forgetCalls(fixture.generator.poll);

        const { sleeps } = yield* waitOnAdvancingClock(ref, 20);

        const checks = yield* statusChecks;
        assert.deepStrictEqual(sleeps, []);
        assert.strictEqual(checks, 0);
      });
    });

    it.effect('stops when the generation is deleted while waiting', () => {
      return Effect.gen(function* () {
        const { ref } = yield* submitted;
        yield* reportStatuses(['Pending']);
        yield* deleteDuringStatusCheck(ref);

        const failure = yield* Effect.flip(waitOnAdvancingClock(ref, 20));

        assert.strictEqual(failure._tag, 'NotFoundError');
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

        const secondCheck = yield* Effect.fromOption(Array.get(recordedCalls(fixture.generator.poll), 1));
        assertSome(Option.map(Option.fromUndefinedOr(secondCheck[2]), Duration.toMillis), 1);
      });
    });

    it.effect('does not start another check when a timer wakes after the deadline', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* submitted;
        yield* keepPending;
        const elapsed = yield* Ref.make(0);

        yield* app.waitForGeneration(ref, 20).pipe(Effect.provideService(Clock.Clock, wakingAt(elapsed, 20_001)));

        const checks = yield* statusChecks;
        assert.strictEqual(checks, 1);
      });
    });
  });
});
