import { describe, layer } from '@effect/vitest';
import { strictEqual } from '@effect/vitest/utils';
import { Deferred, Effect, Fiber, Option, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared, submitted } from '#tests/helpers/application-scenarios.ts';
import { keepPending } from '#tests/helpers/provider-probes.ts';
import { ProviderObservationSchema } from '@/features/generations/model/provider-outcome';
import { BflError, BflRequestFailed } from '@/shared/model/bfl-errors';
import type { GenerationRef } from '@/shared/model/identifiers';

/**
 * Submission that fails with a typed provider error after the request may have been paid for.
 */
const unavailableProvider = () => {
  return Effect.fail(BflError.make({ message: 'Provider unavailable', reason: BflRequestFailed.make() }));
};

/**
 * Submission that dies with a provider defect.
 */
const defectiveProvider = () => {
  return Effect.die(new TypeError('Provider defect'));
};

/**
 * Submission that never answers; it signals when it starts and when it is cancelled.
 */
const hangingProvider = (entered: Deferred.Deferred<void>, cancelled: Deferred.Deferred<void>) => {
  return () => {
    return Deferred.succeed(entered, undefined).pipe(Effect.andThen(Effect.never), Effect.ensuring(Deferred.succeed(cancelled, undefined)));
  };
};

/**
 * Stored status of a generation in an application fixture.
 */
const storedStatus = Effect.fn('storedStatus')(function* (ref: GenerationRef) {
  const fixture = yield* ApplicationFixture;
  const stored = yield* fixture.ports.generations.get(ref);

  return Option.getOrUndefined(Option.map(stored, Struct.get('status')));
});

layer(applicationLayer, { buildPerTest: true })((it) => {
  describe('Generation polling lifecycle', () => {
    it.effect('polls until ready using the Effect clock', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        const { app, ref } = yield* submitted;
        fixture.generator.poll.mockReturnValueOnce(Effect.succeed(ProviderObservationSchema.make({ status: 'Pending' })));
        const fiber = yield* Effect.forkScoped(app.waitForGeneration(ref, 20));
        yield* TestClock.adjust('2500 millis');
        strictEqual((yield* Fiber.join(fiber)).status, 'Ready');
      });
    });

    it.effect('stops polling when the page or request scope is interrupted', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        const { app, ref } = yield* submitted;
        yield* keepPending;
        const fiber = yield* Effect.forkScoped(app.waitForGeneration(ref, 20));
        yield* TestClock.adjust('1 second');
        yield* Fiber.interrupt(fiber);
        yield* TestClock.adjust('30 seconds');
        strictEqual(fixture.generator.poll.mock.calls.length, 1);
      });
    });

    it.effect('does not perform another status check after the deadline', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        const { app, ref } = yield* submitted;
        yield* keepPending;
        const fiber = yield* Effect.forkScoped(app.waitForGeneration(ref, 1));
        yield* TestClock.adjust('1 second');
        yield* Fiber.join(fiber);
        strictEqual(fixture.generator.poll.mock.calls.length, 1);
      });
    });
  });

  describe('Paid submission lifecycle', () => {
    it.effect('does not resubmit a paid generation whose submission outcome is uncertain', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.submit.mockImplementation(unavailableProvider);
        const { app, ref } = yield* prepared;
        yield* app.generate(ref);
        yield* app.generate(ref);
        strictEqual(fixture.generator.submit.mock.calls.length, 1);
      });
    });

    it.effect('records a provider defect as an uncertain submission', () => {
      return Effect.gen(function* () {
        const fixture = yield* ApplicationFixture;
        fixture.generator.submit.mockImplementation(defectiveProvider);
        const { app, ref } = yield* prepared;
        yield* app.generate(ref);
        const status = yield* storedStatus(ref);
        strictEqual(status, 'Unknown');
      });
    });

    it.effect('records an interrupted submission before honoring cancellation', () => {
      return Effect.gen(function* () {
        const entered = yield* Deferred.make<void>();
        const cancelled = yield* Deferred.make<void>();
        const fixture = yield* ApplicationFixture;
        fixture.generator.submit.mockImplementation(hangingProvider(entered, cancelled));
        const { app, ref } = yield* prepared;
        const submitting = yield* Effect.forkScoped(app.generate(ref));
        yield* Deferred.await(entered);
        const interrupting = yield* Effect.forkScoped(Fiber.interrupt(submitting));
        yield* Deferred.await(cancelled);
        yield* Fiber.join(interrupting);
        const status = yield* storedStatus(ref);
        strictEqual(status, 'Unknown');
      });
    });
  });
});
