import { describe, layer } from '@effect/vitest';
import { assertInstanceOf, strictEqual } from '@effect/vitest/utils';
import { Deferred, Effect, Fiber, Option, Ref, Struct } from 'effect';
import { TestClock } from 'effect/testing';
import { vi } from 'vite-plus/test';

import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer, prepared } from '#tests/helpers/application.ts';
import { stubClient } from '#tests/helpers/http-client.ts';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';
import { waitForGeneration } from '@/features/generations/lib/generation-polling';
import { ValidationError } from '@/shared/model/domain-errors';
import { BflError, BflRequestFailed } from '@/shared/model/errors';
import { type GenerationRef, requireGenerationRef } from '@/shared/model/identity';

/**
 * Provider status of a generation that is still running.
 */
const PENDING = {
  draft_id: 'draft',
  id: 'request',
  polling_url: 'https://api.bfl.ai/poll',
  status: 'Pending',
};

/**
 * Generation the polling tests wait for.
 */
const REF = generationRef('draft', 'request');

/**
 * Native chat file the attachment tests download.
 */
const FILE = {
  download_url: 'https://files.oaiusercontent.com/photo',
  file_id: 'file',
};

/**
 * Adds one to a counter.
 */
const increment = (count: number) => {
  return count + 1;
};

/**
 * Status check that counts its calls and always reports a pending generation.
 */
const countingPendingCheck = (calls: Ref.Ref<number>) => {
  return () => {
    return Ref.update(calls, increment).pipe(Effect.as(PENDING));
  };
};

/**
 * Chat image source whose response body is the given stream.
 */
const streamingSource = (body: ReadableStream<Uint8Array>) => {
  return new ChatImageSource(stubClient(vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(body))));
};

/**
 * Stream that counts its cancellations and optionally signals its first pull.
 */
const cancellableBody = (cancelled: Ref.Ref<number>, pulled?: Deferred.Deferred<void>) => {
  return new ReadableStream<Uint8Array>(
    {
      cancel: () => {
        Effect.runSync(Ref.update(cancelled, increment));
      },
      pull: () => {
        if (pulled !== undefined) {
          Effect.runSync(Deferred.succeed(pulled, undefined));
        }
      },
    },
    { highWaterMark: 0 },
  );
};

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

// Every case runs on its own application fixture; the polling and download cases leave it unused.
layer(applicationLayer, { buildPerTest: true })((it) => {
  describe('Generation polling lifecycle', () => {
    it.effect('polls until ready using the Effect clock', () => {
      return Effect.gen(function* () {
        const calls = yield* Ref.make(0);

        const check = Ref.updateAndGet(calls, increment).pipe(
          Effect.map((count) => {
            return { ...PENDING, status: count === 2 ? 'Ready' : 'Pending' };
          }),
        );

        const fiber = yield* Effect.forkScoped(
          waitForGeneration(REF, 20, () => {
            return check;
          }),
        );

        yield* TestClock.adjust('2500 millis');
        strictEqual((yield* Fiber.join(fiber)).status, 'Ready');
      });
    });

    it.effect('stops polling when the page or request scope is interrupted', () => {
      return Effect.gen(function* () {
        const calls = yield* Ref.make(0);
        const fiber = yield* Effect.forkScoped(waitForGeneration(REF, 20, countingPendingCheck(calls)));
        yield* TestClock.adjust('1 second');
        yield* Fiber.interrupt(fiber);
        yield* TestClock.adjust('30 seconds');
        const checks = yield* Ref.get(calls);
        strictEqual(checks, 1);
      });
    });

    it.effect('does not perform another status check after the deadline', () => {
      return Effect.gen(function* () {
        const calls = yield* Ref.make(0);
        const fiber = yield* Effect.forkScoped(waitForGeneration(REF, 1, countingPendingCheck(calls)));
        yield* TestClock.adjust('1 second');
        yield* Fiber.join(fiber);
        const checks = yield* Ref.get(calls);
        strictEqual(checks, 1);
      });
    });
  });

  describe('Attachment download lifecycle', () => {
    it.effect('cancels an unfinished attachment body when its fiber is interrupted', () => {
      return Effect.gen(function* () {
        const pulled = yield* Deferred.make<void>();
        const cancelled = yield* Ref.make(0);
        const fiber = yield* Effect.forkScoped(streamingSource(cancellableBody(cancelled, pulled)).download(FILE));
        yield* Deferred.await(pulled);
        yield* Fiber.interrupt(fiber);
        const cancellations = yield* Ref.get(cancelled);
        strictEqual(cancellations, 1);
      });
    });

    it.effect('releases a stalled attachment when its download deadline expires', () => {
      return Effect.gen(function* () {
        const cancelled = yield* Ref.make(0);
        const body = cancellableBody(cancelled);
        const fiber = yield* streamingSource(body).download(FILE).pipe(Effect.result, Effect.forkScoped);
        yield* TestClock.adjust('20 seconds');
        yield* Fiber.join(fiber);
        const cancellations = yield* Ref.get(cancelled);
        strictEqual(cancellations, 1);
      });
    });
  });

  describe('Paid submission lifecycle', () => {
    it.effect('retains an uncertain paid submission instead of resubmitting a typed failure', () => {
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

    it.effect('rejects invalid identifiers as a typed Result without throwing', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(Effect.fromResult(requireGenerationRef('../other', 'request')));
        assertInstanceOf(failure, ValidationError);
      });
    });
  });
});
