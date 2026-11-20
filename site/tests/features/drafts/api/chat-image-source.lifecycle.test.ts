import { assert, describe, it } from '@effect/vitest';
import { Deferred, Effect, Fiber, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { respondWith } from '#tests/helpers/fetch-stub.ts';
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
 * Chat image source whose response body is the given stream.
 */
const streamingSource = (body: ReadableStream<Uint8Array>) => {
  return new ChatImageSource(
    stubClient(
      respondWith(() => {
        return new Response(body);
      }),
    ),
  );
};

/**
 * Stream that never yields data, counts its cancellations and optionally signals its first pull.
 */
const cancellableBody = (cancelled: MutableRef.MutableRef<number>, pulled?: Deferred.Deferred<void>) => {
  return new ReadableStream<Uint8Array>(
    {
      cancel: () => {
        MutableRef.increment(cancelled);
      },
      pull: () => {
        if (pulled !== undefined) {
          Deferred.doneUnsafe(pulled, Effect.void);
        }
      },
    },
    { highWaterMark: 0 },
  );
};

describe('Chat image source lifecycle', () => {
  it.effect('cancels an unfinished attachment body when its fiber is interrupted', () => {
    return Effect.gen(function* () {
      const pulled = yield* Deferred.make<void>();
      const cancelled = MutableRef.make(0);
      const body = cancellableBody(cancelled, pulled);
      const fiber = yield* Effect.forkScoped(streamingSource(body).download(FILE));
      yield* Deferred.await(pulled);

      yield* Fiber.interrupt(fiber);

      assert.strictEqual(MutableRef.get(cancelled), 1);
    });
  });

  it.effect('releases a stalled attachment when its download deadline expires', () => {
    return Effect.gen(function* () {
      const cancelled = MutableRef.make(0);
      const body = cancellableBody(cancelled);
      const fiber = yield* streamingSource(body).download(FILE).pipe(Effect.result, Effect.forkScoped);

      yield* TestClock.adjust('20 seconds');
      yield* Fiber.join(fiber);

      assert.strictEqual(MutableRef.get(cancelled), 1);
    });
  });
});
