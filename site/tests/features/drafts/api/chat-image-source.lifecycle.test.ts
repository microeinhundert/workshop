import { describe, it } from '@effect/vitest';
import { strictEqual } from '@effect/vitest/utils';
import { Deferred, Effect, Fiber, Ref } from 'effect';
import { TestClock } from 'effect/testing';
import { vi } from 'vite-plus/test';

import { stubClient } from '#tests/helpers/http-client-stub.ts';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';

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
