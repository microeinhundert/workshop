import { expect, it } from '@effect/vitest';
import { Deferred, Effect, Fiber, Ref } from 'effect';
import { TestClock } from 'effect/testing';
import { BflImageGenerator } from '../../worker/adapters/outbound/bfl-generator.ts';
import { generationFixture } from './fixture.ts';

it.effect('bounds the response-header wait and records an uncertain paid outcome', () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>(),
      calls = yield* Ref.make(0);
    const provider = new BflImageGenerator(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          Effect.runSync(Ref.update(calls, (n) => n + 1));
          Effect.runSync(Deferred.succeed(started, undefined));
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), {
            once: true,
          });
        }),
    );
    const fixture = generationFixture((input, key) => provider.submit(input, key));
    const fiber = yield* Effect.forkScoped(fixture.generate);
    yield* Deferred.await(started);
    yield* TestClock.adjust('30 seconds');
    yield* Fiber.join(fiber);
    yield* fixture.generate;
    expect(yield* Ref.get(calls)).toBe(1);
    expect(fixture.jobs.get('request')?.toJSON().status).toBe('Unknown');
  }),
);
it.effect('bounds a stalled response body as well as headers', () =>
  Effect.gen(function* () {
    const cancelled = yield* Ref.make(false),
      reading = yield* Deferred.make<void>();
    const provider = new BflImageGenerator((_url, init) =>
      Promise.resolve(
        new Response(
          new ReadableStream<Uint8Array>(
            {
              start(controller) {
                init?.signal?.addEventListener(
                  'abort',
                  () => {
                    Effect.runSync(Ref.set(cancelled, true));
                    controller.error(new Error('aborted'));
                  },
                  { once: true },
                );
              },
              pull() {
                Effect.runSync(Deferred.succeed(reading, undefined));
              },
            },
            { highWaterMark: 0 },
          ),
          { headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    const fiber = yield* Effect.forkScoped(
      Effect.result(
        provider.submit({ prompt: 'mock', images: {}, resolution: '2k' }, 'mock'),
      ),
    );
    yield* Deferred.await(reading);
    yield* TestClock.adjust('30 seconds');
    yield* Fiber.join(fiber);
    expect(yield* Ref.get(cancelled)).toBe(true);
  }),
);
