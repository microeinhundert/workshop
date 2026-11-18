import { describe, it } from '@effect/vitest';
import { assertTrue, strictEqual } from '@effect/vitest/utils';
import { Deferred, Effect, Fiber, Ref } from 'effect';
import { TestClock } from 'effect/testing';
import { vi } from 'vite-plus/test';

import { application } from '#tests/helpers/application.ts';
import { type Fetcher, stubClient } from '#tests/helpers/http-client.ts';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';

/**
 * Provider request whose headers never arrive; it signals the call and rejects only when aborted.
 * Aborting the request signal interrupts the waiting Effect, which rejects the returned Promise.
 */
const awaitingHeaders = (started: Deferred.Deferred<void>): Fetcher => {
  return async (_url, init) => {
    const neverResponds = Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never));

    return await Effect.runPromise(neverResponds, { signal: init?.signal ?? undefined });
  };
};

/**
 * JSON response whose body stalls after headers; it signals the first read and records the abort.
 */
const stallingBody = (reading: Deferred.Deferred<void>, aborted: Ref.Ref<boolean>): Fetcher => {
  return async (_url, init) => {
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

    return await Promise.resolve(new Response(body, { headers: { 'content-type': 'application/json' } }));
  };
};

describe('Paid submission deadlines', () => {
  it.effect('bounds the response-header wait and records an uncertain paid outcome', () => {
    const started = Deferred.makeUnsafe<void>();
    const fetch = vi.fn<Fetcher>(awaitingHeaders(started));
    const provider = new BflImageGenerator(stubClient(fetch));
    const fixture = application(provider.submit.bind(provider));

    return Effect.gen(function* () {
      const { app, ref } = yield* fixture.prepared;
      const fiber = yield* Effect.forkScoped(app.generate(ref));
      yield* Deferred.await(started);
      yield* TestClock.adjust('30 seconds');
      yield* Fiber.join(fiber);
      yield* app.generate(ref);
      strictEqual(fetch.mock.calls.length, 1);
      strictEqual((yield* fixture.ports.generations.get(ref))?.status, 'Unknown');
    });
  });

  it.effect('bounds a stalled response body as well as headers', () => {
    return Effect.gen(function* () {
      const reading = yield* Deferred.make<void>();
      const aborted = yield* Ref.make(false);
      const provider = new BflImageGenerator(stubClient(stallingBody(reading, aborted)));
      const fiber = yield* Effect.forkScoped(Effect.result(provider.submit({ images: {}, prompt: 'mock', resolution: '2k' }, 'mock')));
      yield* Deferred.await(reading);
      yield* TestClock.adjust('30 seconds');
      yield* Fiber.join(fiber);
      assertTrue(yield* Ref.get(aborted));
    });
  });
});
