import { expect, it } from '@effect/vitest';
import { Deferred, Effect, Fiber, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { BflImageGenerator } from '@/features/generations/api/bfl-generator';

import { generationFixture } from './fixture.ts';

const increment = (count: number) => {
  return count + 1;
};

// Test bodies are named generators so the lint rule recognizes their expectations as function-scoped.
const boundsResponseHeaderWait = function* () {
  const started = yield* Deferred.make<void>();
  const calls = yield* Ref.make(0);
  const provider = new BflImageGenerator(async (_url, init) => {
    return await new Promise<Response>((_resolve, reject) => {
      Effect.runSync(Ref.update(calls, increment));
      Effect.runSync(Deferred.succeed(started, undefined));
      init?.signal?.addEventListener(
        'abort',
        () => {
          reject(new Error('aborted'));
        },
        { once: true },
      );
    });
  });
  const fixture = generationFixture((input, key) => {
    return provider.submit(input, key);
  });
  const fiber = yield* Effect.forkScoped(fixture.generate);
  yield* Deferred.await(started);
  yield* TestClock.adjust('30 seconds');
  yield* Fiber.join(fiber);
  yield* fixture.generate;
  expect(yield* Ref.get(calls)).toBe(1);
  expect(fixture.jobs.get('request')?.toJSON().status).toBe('Unknown');
};

const boundsStalledResponseBody = function* () {
  const cancelled = yield* Ref.make(false);
  const reading = yield* Deferred.make<void>();
  const provider = new BflImageGenerator(async (_url, init) => {
    return await Promise.resolve(
      new Response(
        new ReadableStream<Uint8Array>(
          {
            pull: () => {
              Effect.runSync(Deferred.succeed(reading, undefined));
            },
            start: (controller) => {
              init?.signal?.addEventListener(
                'abort',
                () => {
                  Effect.runSync(Ref.set(cancelled, true));
                  controller.error(new Error('aborted'));
                },
                { once: true },
              );
            },
          },
          { highWaterMark: 0 },
        ),
        { headers: { 'content-type': 'application/json' } },
      ),
    );
  });
  const fiber = yield* Effect.forkScoped(Effect.result(provider.submit({ images: {}, prompt: 'mock', resolution: '2k' }, 'mock')));
  yield* Deferred.await(reading);
  yield* TestClock.adjust('30 seconds');
  yield* Fiber.join(fiber);
  expect(yield* Ref.get(cancelled)).toBe(true);
};

it.effect('bounds the response-header wait and records an uncertain paid outcome', () => {
  return Effect.gen(boundsResponseHeaderWait);
});

it.effect('bounds a stalled response body as well as headers', () => {
  return Effect.gen(boundsStalledResponseBody);
});
