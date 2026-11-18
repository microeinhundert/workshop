import { expect, it } from '@effect/vitest';
import { Clock, Deferred, Effect, Fiber, Ref, Result } from 'effect';
import { TestClock } from 'effect/testing';
import { waitForGeneration } from '../../worker/application/generation-polling.ts';
import { GenerationRef } from '../../worker/domain/identity.ts';
import { ChatImageSource } from '../../worker/adapters/outbound/chat-image-source.ts';
import { BflError } from '../../worker/application/errors.ts';
import { generationFixture } from './fixture.ts';
const pending = {
  id: 'request',
  draft_id: 'draft',
  status: 'Pending',
  polling_url: 'https://api.bfl.ai/poll',
};
const ref = new GenerationRef('draft', 'request');
const time = {
  millis: Clock.currentTimeMillis,
  timestamp: Effect.succeed('test'),
  sleep: (ms: number) => Effect.sleep(ms),
};
const file = {
  file_id: 'file',
  download_url: 'https://files.oaiusercontent.com/photo',
};

it.effect('polls until ready using the Effect clock', () =>
  Effect.gen(function* () {
    const calls = yield* Ref.make(0);
    const check = Ref.updateAndGet(calls, (count) => count + 1).pipe(
      Effect.map((count) => ({
        ...pending,
        status: count === 2 ? 'Ready' : 'Pending',
      })),
    );
    const fiber = yield* Effect.forkScoped(
      waitForGeneration(ref, 20, time, () => check),
    );
    yield* TestClock.adjust('2500 millis');
    expect((yield* Fiber.join(fiber)).status).toBe('Ready');
  }),
);
it.effect('stops polling when the page or request scope is interrupted', () =>
  Effect.gen(function* () {
    const calls = yield* Ref.make(0);
    const fiber = yield* Effect.forkScoped(
      waitForGeneration(ref, 20, time, () =>
        Ref.update(calls, (count) => count + 1).pipe(Effect.as(pending)),
      ),
    );
    yield* TestClock.adjust('1 second');
    yield* Fiber.interrupt(fiber);
    yield* TestClock.adjust('30 seconds');
    expect(yield* Ref.get(calls)).toBe(1);
  }),
);
it.effect('does not perform another status check after the deadline', () =>
  Effect.gen(function* () {
    const calls = yield* Ref.make(0);
    const fiber = yield* Effect.forkScoped(
      waitForGeneration(ref, 1, time, () =>
        Ref.update(calls, (count) => count + 1).pipe(Effect.as(pending)),
      ),
    );
    yield* TestClock.adjust('1 second');
    yield* Fiber.join(fiber);
    expect(yield* Ref.get(calls)).toBe(1);
  }),
);
it.effect('cancels an unfinished attachment body when its fiber is interrupted', () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const cancelled = yield* Ref.make(0);
    const source = new ChatImageSource(() =>
      Promise.resolve(
        new Response(
          new ReadableStream<Uint8Array>(
            {
              pull() {
                Effect.runSync(Deferred.succeed(started, undefined));
              },
              cancel() {
                Effect.runSync(Ref.update(cancelled, (count) => count + 1));
              },
            },
            { highWaterMark: 0 },
          ),
        ),
      ),
    );
    const fiber = yield* Effect.forkScoped(source.download(file));
    yield* Deferred.await(started);
    yield* Fiber.interrupt(fiber);
    expect(yield* Ref.get(cancelled)).toBe(1);
  }),
);
it.effect('releases a stalled attachment when its download deadline expires', () =>
  Effect.gen(function* () {
    const cancelled = yield* Ref.make(0);
    const source = new ChatImageSource(() =>
      Promise.resolve(
        new Response(
          new ReadableStream<Uint8Array>({
            cancel() {
              Effect.runSync(Ref.update(cancelled, (count) => count + 1));
            },
          }),
        ),
      ),
    );
    const fiber = yield* Effect.forkScoped(Effect.result(source.download(file)));
    yield* TestClock.adjust('20 seconds');
    yield* Fiber.join(fiber);
    expect(yield* Ref.get(cancelled)).toBe(1);
  }),
);
it.effect(
  'retains an uncertain paid submission instead of resubmitting a typed failure',
  () =>
    Effect.gen(function* () {
      const calls = yield* Ref.make(0);
      const fixture = generationFixture(() =>
        Ref.update(calls, (count) => count + 1).pipe(
          Effect.andThen(Effect.fail(new BflError('Provider unavailable'))),
        ),
      );
      yield* fixture.generate;
      yield* fixture.generate;
      expect(yield* Ref.get(calls)).toBe(1);
    }),
);
it.effect('records a provider defect as an uncertain submission', () =>
  Effect.gen(function* () {
    const fixture = generationFixture(() =>
      Effect.die(new TypeError('Provider defect')),
    );
    yield* fixture.generate;
    expect(fixture.jobs.get('request')?.toJSON().status).toBe('Unknown');
  }),
);
it.effect('saves a claimed submission before honoring interruption', () =>
  Effect.gen(function* () {
    const entered = yield* Deferred.make<void>(),
      release = yield* Deferred.make<void>();
    const fixture = generationFixture(() =>
      Deferred.succeed(entered, undefined).pipe(
        Effect.andThen(Deferred.await(release)),
        Effect.as({ status: 'Pending', polling_url: 'https://api.bfl.ai/poll' }),
      ),
    );
    const submitting = yield* Effect.forkScoped(fixture.generate);
    yield* Deferred.await(entered);
    const interrupting = yield* Effect.forkScoped(Fiber.interrupt(submitting));
    yield* Deferred.succeed(release, undefined);
    yield* Fiber.join(interrupting);
    expect(fixture.jobs.get('request')?.toJSON().status).toBe('Pending');
  }),
);
it.effect('rejects invalid identifiers as a typed Result without throwing', () =>
  Effect.gen(function* () {
    const outcome = GenerationRef.make('../other', 'request');
    expect(Result.isFailure(outcome) && outcome.failure._tag).toBe('ValidationError');
  }),
);
