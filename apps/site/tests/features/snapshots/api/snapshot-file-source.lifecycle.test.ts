import { assert, describe, it } from '@effect/vitest';
import { neverAnswering, respondWith, scriptedFetch } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { Duration, Effect, Exit, Fiber, MutableRef, Option, Scope } from 'effect';
import { TestClock } from 'effect/testing';

import { DownloadTransportFailed, SnapshotDownloadFailedError } from '#src/shared/model/snapshot-download-failures.ts';
import { bytesOf, fetchOriginal, ORIGINAL_URL } from '#tests/helpers/snapshot-file-fetching.ts';
import { fileSourceOver } from '#tests/helpers/snapshot-file-source.ts';

/**
 * A fetch stub that answers with an endless JPEG body and keeps the abort signal of the request it got.
 */
const keepingSignal = (signal: MutableRef.MutableRef<Option.Option<AbortSignal>>) => {
  return scriptedFetch((_input, init) => {
    MutableRef.set(signal, Option.fromNullishOr(init?.signal));

    return Promise.resolve(
      new Response(new Uint8Array(1024), {
        headers: {
          'content-type': 'image/jpeg',
        },
      }),
    );
  });
};

describe('Snapshot file lifecycle', () => {
  it.effect('fails a provider that does not answer within 30 seconds as not delivered', () => {
    return Effect.gen(function* () {
      const source = yield* fileSourceOver(neverAnswering().run);

      const download = yield* source
        .download({
          url: ORIGINAL_URL,
          variant: 'original',
        })
        .pipe(Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(Duration.seconds(30));
      const failure = yield* Fiber.join(download);

      assert.instanceOf(failure, SnapshotDownloadFailedError);
      assert.deepStrictEqual(failure.reason, DownloadTransportFailed.make());
    });
  });

  it.effect('cuts off a body that stalls for 15 seconds between two chunks as not delivered', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(
          new ReadableStream<Uint8Array>({
            start: (controller) => {
              controller.enqueue(new Uint8Array(16));
            },
          }),
          {
            headers: {
              'content-type': 'image/jpeg',
            },
          },
        );
      });

      const file = yield* fetchOriginal(fetch);
      const reading = yield* bytesOf(file).pipe(Effect.flip, Effect.forkChild);

      // The chunk arrives through the real event loop, after which the idle deadline starts on the test clock.
      yield* Duration.millis(20).pipe(Effect.sleep, TestClock.withLive);
      yield* TestClock.adjust(Duration.seconds(15));
      const failure = yield* Fiber.join(reading);

      assert.instanceOf(failure, SnapshotDownloadFailedError);
      assert.deepStrictEqual(failure.reason, DownloadTransportFailed.make());
    });
  });

  it.effect('aborts the transfer when the scope the response lives in closes before the body is read to its end', () => {
    return Effect.gen(function* () {
      const signal = MutableRef.make(Option.none<AbortSignal>());
      const scope = yield* Scope.make();
      const source = yield* fileSourceOver(keepingSignal(signal).run);

      yield* source
        .download({
          url: ORIGINAL_URL,
          variant: 'original',
        })
        .pipe(Scope.provide(scope));

      const openBefore = Option.map(MutableRef.get(signal), (sent) => {
        return sent.aborted;
      });

      yield* Scope.close(scope, Exit.void);

      const openAfter = Option.map(MutableRef.get(signal), (sent) => {
        return sent.aborted;
      });

      assert.deepStrictEqual([openBefore, openAfter], [Option.some(false), Option.some(true)]);
    });
  });
});
