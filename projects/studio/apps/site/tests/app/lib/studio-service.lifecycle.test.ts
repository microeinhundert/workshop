import { assert, describe, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Deferred, Duration, Effect, Fiber, Function, Option, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { BflError, BflNotSent, BflRequestFailed } from '#src/shared/model/bfl-failures.ts';
import { type GenerationRef, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared, submitted } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions, keepPending, statusChecks } from '#tests/helpers/provider-probes.ts';

/**
 * Submission that fails with a typed provider error after the request may have been paid for.
 */
const unavailableProvider = () => {
  return Effect.fail(
    BflError.make({
      message: 'Provider unavailable',
      reason: BflRequestFailed.make(),
    }),
  );
};

/**
 * Submission that fails before its request reached the provider.
 */
const unsentProvider = () => {
  return Effect.fail(
    BflError.make({
      message: 'Could not encode BFL submission',
      reason: BflNotSent.make(),
    }),
  );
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
  const applicationFixture = yield* ApplicationFixture;
  const stored = yield* applicationFixture.ports.generations.get(ref);

  return Option.map(stored, Struct.get('status'));
});

layer(applicationLayer, {
  buildPerTest: true,
})('Generation lifecycle', (it) => {
  describe('Generation polling lifecycle', () => {
    it.effect('polls until ready using the Effect clock', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        const { app, ref } = yield* submitted;
        answerNext(
          applicationFixture.generator.poll,
          Function.constant(
            Effect.succeed(
              ProviderObservationSchema.make({
                status: 'Pending',
              }),
            ),
          ),
        );

        const fiber = yield* Effect.forkScoped(
          app.waitForGeneration({
            ...ref,
            waitSeconds: 20,
          }),
        );

        yield* TestClock.adjust(Duration.millis(2500));
        const response = yield* Fiber.join(fiber);

        assert.strictEqual(response.status, 'Ready');
      });
    });

    it.effect('stops polling when the page or request scope is interrupted', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* submitted;
        yield* keepPending;

        const fiber = yield* Effect.forkScoped(
          app.waitForGeneration({
            ...ref,
            waitSeconds: 20,
          }),
        );

        yield* TestClock.adjust(Duration.seconds(1));
        yield* Fiber.interrupt(fiber);
        yield* TestClock.adjust(Duration.seconds(30));

        const checks = yield* statusChecks;
        assert.strictEqual(checks, 1);
      });
    });

    it.effect('does not perform another status check after the deadline', () => {
      return Effect.gen(function* () {
        const { app, ref } = yield* submitted;
        yield* keepPending;

        const fiber = yield* Effect.forkScoped(
          app.waitForGeneration({
            ...ref,
            waitSeconds: 1,
          }),
        );

        yield* TestClock.adjust(Duration.seconds(1));
        yield* Fiber.join(fiber);

        const checks = yield* statusChecks;
        assert.strictEqual(checks, 1);
      });
    });
  });

  describe('Paid submission lifecycle', () => {
    it.effect('does not resubmit a paid generation whose submission outcome is uncertain', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        answerAlways(applicationFixture.generator.submit, unavailableProvider);
        const { app, ref } = yield* prepared;

        yield* app.generate(ref);
        yield* app.generate(ref);

        yield* expectSubmissions(1);
      });
    });

    it.effect('rejects a submission that failed before reaching the provider, saying nothing was sent', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        answerAlways(applicationFixture.generator.submit, unsentProvider);
        const { app, ref } = yield* prepared;

        const generation = yield* app.generate(ref);

        assert.strictEqual(generation.status, 'Rejected');
        assert.strictEqual(generation.message, 'Nothing was sent to BFL; submit again.');
      });
    });

    it.effect('lets a new request replace one that failed before reaching the provider', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        answerNext(applicationFixture.generator.submit, unsentProvider);
        const { app, ref } = yield* prepared;
        yield* app.generate(ref);

        yield* app.generate({
          ...ref,
          requestId: RequestIdSchema.make('second-attempt'),
        });

        yield* expectSubmissions(2);
      });
    });

    it.effect('records a provider defect as an uncertain submission', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        answerAlways(applicationFixture.generator.submit, defectiveProvider);
        const { app, ref } = yield* prepared;

        yield* app.generate(ref);

        const status = yield* storedStatus(ref);
        assertSome(status, 'Unknown');
      });
    });

    it.effect('lets a new request replace one the provider failed on the same draft', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        const { app, ref } = yield* submitted;
        answerNext(
          applicationFixture.generator.poll,
          Function.constant(
            Effect.succeed(
              ProviderObservationSchema.make({
                status: 'Failed',
              }),
            ),
          ),
        );
        yield* app.waitForGeneration({
          ...ref,
          waitSeconds: 0,
        });

        yield* app.generate({
          ...ref,
          requestId: RequestIdSchema.make('second-attempt'),
        });

        yield* expectSubmissions(2);
      });
    });

    it.effect('refuses a new request while the outcome of the one on its draft is uncertain', () => {
      return Effect.gen(function* () {
        const applicationFixture = yield* ApplicationFixture;
        answerAlways(applicationFixture.generator.submit, unavailableProvider);
        const { app, ref } = yield* prepared;
        yield* app.generate(ref);

        const failure = yield* Effect.flip(
          app.generate({
            ...ref,
            requestId: RequestIdSchema.make('second-attempt'),
          }),
        );

        assert.strictEqual(failure._tag, 'ValidationError');
        yield* expectSubmissions(1);
      });
    });

    it.effect('names the request on its draft while the provider is still answering', () => {
      return Effect.gen(function* () {
        const entered = yield* Deferred.make<void>();
        const cancelled = yield* Deferred.make<void>();
        const applicationFixture = yield* ApplicationFixture;
        answerAlways(applicationFixture.generator.submit, hangingProvider(entered, cancelled));
        const { app, ref } = yield* prepared;

        yield* Effect.forkScoped(app.generate(ref));
        yield* Deferred.await(entered);
        const draft = yield* applicationFixture.ports.compositions.get(ref.draftId);

        assertSome(Option.map(draft, Struct.get('lastJob')), ref.requestId);
      });
    });

    it.effect('records an interrupted submission before honoring cancellation', () => {
      return Effect.gen(function* () {
        const entered = yield* Deferred.make<void>();
        const cancelled = yield* Deferred.make<void>();
        const applicationFixture = yield* ApplicationFixture;
        answerAlways(applicationFixture.generator.submit, hangingProvider(entered, cancelled));
        const { app, ref } = yield* prepared;

        const submitting = yield* Effect.forkScoped(app.generate(ref));
        yield* Deferred.await(entered);
        const interrupting = yield* submitting.pipe(Fiber.interrupt, Effect.forkScoped);
        yield* Deferred.await(cancelled);
        yield* Fiber.join(interrupting);

        const status = yield* storedStatus(ref);
        assertSome(status, 'Unknown');
      });
    });
  });
});
