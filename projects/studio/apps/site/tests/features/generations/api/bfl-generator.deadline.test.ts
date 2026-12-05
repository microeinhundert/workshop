import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { type Fetcher, stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Deferred, Duration, Effect, Fiber, Number, Option, Redacted, Ref, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { BflImageGenerator } from '#src/features/generations/api/bfl-generator.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';

/**
 * Provider request whose headers never arrive; it counts the call, signals it and rejects only when aborted.
 * Aborting the request signal interrupts the waiting Effect, which rejects the returned Promise.
 */
const awaitingHeaders = (started: Deferred.Deferred<void>, calls: Ref.Ref<number>): Fetcher => {
  return (_url, init) => {
    const neverResponds = Ref.update(calls, Number.increment).pipe(Effect.andThen(Deferred.succeed(started, undefined)), Effect.andThen(Effect.never));

    return Effect.runPromise(neverResponds, {
      signal: init?.signal ?? undefined,
    });
  };
};

/**
 * JSON response whose body stalls after headers; it signals the first read and records the abort.
 */
const stallingBody = (reading: Deferred.Deferred<void>, aborted: Ref.Ref<boolean>): Fetcher => {
  return (_url, init) => {
    const body = new ReadableStream<Uint8Array>(
      {
        pull: () => {
          Effect.runSync(Deferred.succeed(reading, undefined));
        },
        start: (controller) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              Effect.runSync(Ref.set(aborted, true));
              controller.error(new Error('aborted'));
            },
            {
              once: true,
            },
          );
        },
      },
      {
        highWaterMark: 0,
      },
    );

    return Effect.runPromise(
      Effect.succeed(
        new Response(body, {
          headers: {
            'content-type': 'application/json',
          },
        }),
      ),
    );
  };
};

layer(applicationLayer, {
  buildPerTest: true,
})('Paid submission deadlines', (it) => {
  it.effect('bounds the response-header wait and records an uncertain paid outcome', () => {
    return Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      const calls = yield* Ref.make(0);
      const client = yield* stubClient(awaitingHeaders(started, calls));
      const provider = new BflImageGenerator(client);
      const applicationFixture = yield* ApplicationFixture;
      answerAlways(applicationFixture.generator.submit, provider.submit.bind(provider));
      const { app, ref } = yield* prepared;

      const fiber = yield* Effect.forkScoped(app.generate(ref));
      yield* Deferred.await(started);
      yield* TestClock.adjust(Duration.seconds(30));
      yield* Fiber.join(fiber);
      yield* app.generate(ref);
      const fetched = yield* Ref.get(calls);
      const stored = yield* applicationFixture.ports.generations.get(ref);

      assert.strictEqual(fetched, 1);
      assertSome(Option.map(stored, Struct.get('status')), 'Unknown');
    });
  });

  it.effect('bounds a stalled response body as well as headers', () => {
    return Effect.gen(function* () {
      const reading = yield* Deferred.make<void>();
      const aborted = yield* Ref.make(false);
      const client = yield* stubClient(stallingBody(reading, aborted));
      const provider = new BflImageGenerator(client);

      const fiber = yield* provider
        .submit(
          {
            boundingBoxes: [],
            images: {},
            prompt: 'mock',
            resolution: '2k',
          },
          Redacted.make('mock'),
        )
        .pipe(Effect.result, Effect.forkScoped);

      yield* Deferred.await(reading);
      yield* TestClock.adjust(Duration.seconds(30));
      yield* Fiber.join(fiber);
      const isAborted = yield* Ref.get(aborted);

      assert.isTrue(isAborted);
    });
  });
});
