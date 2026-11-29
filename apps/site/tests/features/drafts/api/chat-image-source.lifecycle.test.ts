import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { Deferred, Duration, Effect, Fiber, MutableRef, Predicate } from 'effect';
import { TestClock } from 'effect/testing';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';

/**
 * Native chat file the attachment tests download.
 */
const FILE = {
  download_url: 'https://files.oaiusercontent.com/photo',
  file_id: 'file',
};

/**
 * Downloads the chat file from a source whose response body is the given stream.
 */
const streamedDownload = Effect.fnUntraced(function* (body: ReadableStream<Uint8Array>) {
  const fetch = respondWith(() => {
    return new Response(body);
  });

  const client = yield* stubClient(fetch.run);
  const permit = yield* CodecPermit.make;

  return yield* new ChatImageSource(client, permit).download({
    file: FILE,
  });
});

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
        if (Predicate.isNotUndefined(pulled)) {
          Deferred.doneUnsafe(pulled, Effect.void);
        }
      },
    },
    {
      highWaterMark: 0,
    },
  );
};

describe('Chat image source lifecycle', () => {
  it.effect('cancels an unfinished attachment body when its fiber is interrupted', () => {
    return Effect.gen(function* () {
      const pulled = yield* Deferred.make<void>();
      const cancelled = MutableRef.make(0);
      const body = cancellableBody(cancelled, pulled);
      const fiber = yield* Effect.forkScoped(streamedDownload(body));
      yield* Deferred.await(pulled);

      yield* Fiber.interrupt(fiber);

      assert.strictEqual(MutableRef.get(cancelled), 1);
    });
  });

  it.effect('releases a stalled attachment when its download deadline expires', () => {
    return Effect.gen(function* () {
      const cancelled = MutableRef.make(0);
      const body = cancellableBody(cancelled);
      const fiber = yield* streamedDownload(body).pipe(Effect.result, Effect.forkScoped);

      yield* TestClock.adjust(Duration.seconds(20));
      yield* Fiber.join(fiber);

      assert.strictEqual(MutableRef.get(cancelled), 1);
    });
  });
});
