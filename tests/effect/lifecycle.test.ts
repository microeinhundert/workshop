import { expect, it } from '@effect/vitest';
import { Clock, Deferred, Effect, Fiber, Ref, Result } from 'effect';
import { TestClock } from 'effect/testing';

import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { BflError } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';

import { generationFixture } from './fixture.ts';

const pending = {
  draft_id: 'draft',
  id: 'request',
  polling_url: 'https://api.bfl.ai/poll',
  status: 'Pending',
};

const ref = new GenerationRef('draft', 'request');

const time = {
  millis: Clock.currentTimeMillis,
  sleep: (ms: number) => {
    return Effect.sleep(ms);
  },
  timestamp: Effect.succeed('test'),
};

const file = {
  download_url: 'https://files.oaiusercontent.com/photo',
  file_id: 'file',
};

const increment = (count: number) => {
  return count + 1;
};

/** Status check that counts its calls and always reports a pending generation. */
const countingPendingCheck = (calls: Ref.Ref<number>) => {
  return () => {
    return Ref.update(calls, increment).pipe(Effect.as(pending));
  };
};

/** Chat image source whose response body is the given stream. */
const streamingSource = (body: ReadableStream<Uint8Array>) => {
  return new ChatImageSource(async () => {
    return await Promise.resolve(new Response(body));
  });
};

// Test bodies are named generators so the lint rule recognizes their expectations as function-scoped.
const pollsUntilReady = function* () {
  const calls = yield* Ref.make(0);
  const check = Ref.updateAndGet(calls, increment).pipe(
    Effect.map((count) => {
      return {
        ...pending,
        status: count === 2 ? 'Ready' : 'Pending',
      };
    }),
  );
  const fiber = yield* Effect.forkScoped(
    waitForGeneration(ref, 20, time, () => {
      return check;
    }),
  );
  yield* TestClock.adjust('2500 millis');
  expect((yield* Fiber.join(fiber)).status).toBe('Ready');
};

const stopsPollingWhenInterrupted = function* () {
  const calls = yield* Ref.make(0);
  const fiber = yield* Effect.forkScoped(waitForGeneration(ref, 20, time, countingPendingCheck(calls)));
  yield* TestClock.adjust('1 second');
  yield* Fiber.interrupt(fiber);
  yield* TestClock.adjust('30 seconds');
  expect(yield* Ref.get(calls)).toBe(1);
};

const stopsCheckingAfterDeadline = function* () {
  const calls = yield* Ref.make(0);
  const fiber = yield* Effect.forkScoped(waitForGeneration(ref, 1, time, countingPendingCheck(calls)));
  yield* TestClock.adjust('1 second');
  yield* Fiber.join(fiber);
  expect(yield* Ref.get(calls)).toBe(1);
};

const cancelsInterruptedAttachmentBody = function* () {
  const started = yield* Deferred.make<void>();
  const cancelled = yield* Ref.make(0);
  const source = streamingSource(
    new ReadableStream<Uint8Array>(
      {
        cancel: () => {
          Effect.runSync(Ref.update(cancelled, increment));
        },
        pull: () => {
          Effect.runSync(Deferred.succeed(started, undefined));
        },
      },
      { highWaterMark: 0 },
    ),
  );
  const fiber = yield* Effect.forkScoped(source.download(file));
  yield* Deferred.await(started);
  yield* Fiber.interrupt(fiber);
  expect(yield* Ref.get(cancelled)).toBe(1);
};

const releasesStalledAttachment = function* () {
  const cancelled = yield* Ref.make(0);
  const source = streamingSource(
    new ReadableStream<Uint8Array>({
      cancel: () => {
        Effect.runSync(Ref.update(cancelled, increment));
      },
    }),
  );
  const fiber = yield* Effect.forkScoped(Effect.result(source.download(file)));
  yield* TestClock.adjust('20 seconds');
  yield* Fiber.join(fiber);
  expect(yield* Ref.get(cancelled)).toBe(1);
};

const retainsUncertainSubmission = function* () {
  const calls = yield* Ref.make(0);
  const fixture = generationFixture(() => {
    return Ref.update(calls, increment).pipe(Effect.andThen(Effect.fail(new BflError('Provider unavailable'))));
  });
  yield* fixture.generate;
  yield* fixture.generate;
  expect(yield* Ref.get(calls)).toBe(1);
};

const recordsProviderDefect = function* () {
  const fixture = generationFixture(() => {
    return Effect.die(new TypeError('Provider defect'));
  });
  yield* fixture.generate;
  expect(fixture.jobs.get('request')?.toJSON().status).toBe('Unknown');
};

const recordsInterruptedSubmission = function* () {
  const entered = yield* Deferred.make<void>();
  const cancelled = yield* Deferred.make<void>();
  const fixture = generationFixture(() => {
    return Deferred.succeed(entered, undefined).pipe(Effect.andThen(Effect.never), Effect.ensuring(Deferred.succeed(cancelled, undefined)));
  });
  const submitting = yield* Effect.forkScoped(fixture.generate);
  yield* Deferred.await(entered);
  const interrupting = yield* Effect.forkScoped(Fiber.interrupt(submitting));
  yield* Deferred.await(cancelled);
  yield* Fiber.join(interrupting);
  expect(fixture.jobs.get('request')?.toJSON().status).toBe('Unknown');
};

const rejectsInvalidIdentifiers = () => {
  const outcome = GenerationRef.make('../other', 'request');
  expect(Result.isFailure(outcome) && outcome.failure._tag).toBe('ValidationError');
};

it.effect('polls until ready using the Effect clock', () => {
  return Effect.gen(pollsUntilReady);
});

it.effect('stops polling when the page or request scope is interrupted', () => {
  return Effect.gen(stopsPollingWhenInterrupted);
});

it.effect('does not perform another status check after the deadline', () => {
  return Effect.gen(stopsCheckingAfterDeadline);
});

it.effect('cancels an unfinished attachment body when its fiber is interrupted', () => {
  return Effect.gen(cancelsInterruptedAttachmentBody);
});

it.effect('releases a stalled attachment when its download deadline expires', () => {
  return Effect.gen(releasesStalledAttachment);
});

it.effect('retains an uncertain paid submission instead of resubmitting a typed failure', () => {
  return Effect.gen(retainsUncertainSubmission);
});

it.effect('records a provider defect as an uncertain submission', () => {
  return Effect.gen(recordsProviderDefect);
});

it.effect('records an interrupted submission before honoring cancellation', () => {
  return Effect.gen(recordsInterruptedSubmission);
});

it.effect('rejects invalid identifiers as a typed Result without throwing', () => {
  return Effect.sync(rejectsInvalidIdentifiers);
});
