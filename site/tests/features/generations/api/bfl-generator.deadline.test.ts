import { layer } from '@effect/vitest';
import { assertTrue, strictEqual } from '@effect/vitest/utils';
import { Deferred, Effect, Fiber, Option, Redacted, Ref, Struct } from 'effect';
import { TestClock } from 'effect/testing';
import { vi } from 'vite-plus/test';

import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';
import { type Fetcher, stubClient } from '#tests/helpers/http-client-stub.ts';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';

/**
 * Provider request whose headers never arrive; it signals the call and rejects only when aborted.
 * Aborting the request signal interrupts the waiting Effect, which rejects the returned Promise.
 */
const awaitingHeaders = (started: Deferred.Deferred<void>): Fetcher => {
  return (_url, init) => {
    const neverResponds = Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never));

    return Effect.runPromise(neverResponds, { signal: init?.signal ?? undefined });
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
            { once: true },
          );
        },
      },
      { highWaterMark: 0 },
    );

    return Effect.runPromise(Effect.succeed(new Response(body, { headers: { 'content-type': 'application/json' } })));
  };
};

layer(applicationLayer, { buildPerTest: true })('Paid submission deadlines', (it) => {
  it.effect('bounds the response-header wait and records an uncertain paid outcome', () => {
    return Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      const fetch = vi.fn<Fetcher>(awaitingHeaders(started));
      const provider = new BflImageGenerator(stubClient(fetch));
      const fixture = yield* ApplicationFixture;
      fixture.generator.submit.mockImplementation(provider.submit.bind(provider));
      const { app, ref } = yield* prepared;
      const fiber = yield* Effect.forkScoped(app.generate(ref));
      yield* Deferred.await(started);
      yield* TestClock.adjust('30 seconds');
      yield* Fiber.join(fiber);
      yield* app.generate(ref);
      strictEqual(fetch.mock.calls.length, 1);
      const stored = yield* fixture.ports.generations.get(ref);
      strictEqual(Option.getOrUndefined(Option.map(stored, Struct.get('status'))), 'Unknown');
    });
  });

  it.effect('bounds a stalled response body as well as headers', () => {
    return Effect.gen(function* () {
      const reading = yield* Deferred.make<void>();
      const aborted = yield* Ref.make(false);
      const provider = new BflImageGenerator(stubClient(stallingBody(reading, aborted)));
      const fiber = yield* Effect.forkScoped(Effect.result(provider.submit({ images: {}, prompt: 'mock', resolution: '2k' }, Redacted.make('mock'))));
      yield* Deferred.await(reading);
      yield* TestClock.adjust('30 seconds');
      yield* Fiber.join(fiber);
      const isAborted = yield* Ref.get(aborted);
      assertTrue(isAborted);
    });
  });
});
