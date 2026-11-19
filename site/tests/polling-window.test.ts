import { describe, layer } from '@effect/vitest';
import { deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Clock, Duration, Effect, Fiber, Number, Option, Ref, Schema, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { CompositionService } from '@/app/studio-service';
import type { GenerationRef } from '@/shared/model/identity';

import { ApplicationFixture, applicationLayer, completed, detached, expectSubmissions, keepPending, startedGroup, submitted } from './helpers/application.ts';
import { testClock } from './helpers/clock.ts';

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
      fixture.generator.poll.mockReturnValueOnce(Effect.succeed({ status }));
    }
  });
};

/**
 * How many status checks the provider received.
 */
const statusChecks = ApplicationFixture.useSync((fixture) => {
  return fixture.generator.poll.mock.calls.length;
});

/**
 * Makes the provider delete the generation during its next status check and report it as still pending.
 */
const deleteDuringStatusCheck = Effect.fn('deleteDuringStatusCheck')(function* (ref: GenerationRef) {
  const fixture = yield* ApplicationFixture;

  const deletion = yield* detached((app) => {
    return app.deleteGeneration(ref);
  });

  fixture.generator.poll.mockReturnValueOnce(Effect.andThen(Effect.orDie(deletion), Effect.succeed({ status: 'Pending' as const })));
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
        deepStrictEqual([response.id, response.status], [ref.requestId, 'Ready']);
      });
    });

    it.effect('does not wait for a generation without a polling URL', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.submit.mockReturnValue(Effect.succeed({ bfl_id: 'test-job', cost: null, polling_url: '', status: 'Pending' as const }));
        const { response, sleeps } = yield* waitForSubmitted(20);
        deepStrictEqual([response.polling.continue_polling, sleeps], [false, []]);
      });
    });

    it.effect.prop('stops after the first check of a terminal status', { status: TerminalStatus }, ({ status }) => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.poll.mockReturnValue(Effect.succeed({ status }));
        const before = yield* statusChecks;
        yield* waitForSubmitted(20);
        const after = yield* statusChecks;
        strictEqual(after - before, 1);
      });
    });

    it.effect('preserves the provider failure message', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.poll.mockReturnValue(Effect.succeed({ details: { error: 'Provider task failed' }, status: 'Error' as const }));
        const { response } = yield* waitForSubmitted(20);
        deepStrictEqual(response, { ...response, error: 'Provider task failed' });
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
        const { ref } = yield* completed;
        const before = yield* statusChecks;
        const { sleeps } = yield* waitOnAdvancingClock(ref, 20);
        const after = yield* statusChecks;
        deepStrictEqual([sleeps, after], [[], before]);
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

  describe('Group progress', () => {
    it.effect('polls a generating group right away, then once per check interval', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(2);
        yield* keepPending;
        yield* Effect.forkScoped(Stream.runDrain(app.groupProgress(ref)));
        yield* TestClock.adjust('1 second');
        const first = yield* statusChecks;
        yield* TestClock.adjust('1 second');
        const second = yield* statusChecks;
        deepStrictEqual([first, second], [2, 4]);
      });
    });

    it.effect('resumes after the members already checked and ends once the group settles', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(6);
        yield* app.generateBulk(ref, 6);
        const following = yield* Effect.forkScoped(Stream.runCollect(app.groupProgress(ref)));
        yield* TestClock.adjust('2 seconds');
        const states = yield* Fiber.join(following);

        const progress = Array.map(states, (state) => {
          return [state.counts.ready, state.polling.continue_polling];
        });

        deepStrictEqual(progress, [
          [3, true],
          [6, false],
        ]);
      });
    });

    it.effect('never submits queued members while following progress', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(4);
        yield* Stream.runHead(app.groupProgress(ref));
        yield* expectSubmissions(3);
      });
    });

    it.effect('stops polling once its reader is interrupted', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* startedGroup(2);
        yield* keepPending;
        const following = yield* Effect.forkScoped(Stream.runDrain(app.groupProgress(ref)));
        yield* TestClock.adjust('1 second');
        yield* Fiber.interrupt(following);
        yield* TestClock.adjust('30 seconds');
        const checks = yield* statusChecks;
        strictEqual(checks, 2);
      });
    });
  });
});
