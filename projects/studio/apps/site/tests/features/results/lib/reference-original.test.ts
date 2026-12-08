import { assert, describe, it } from '@effect/vitest';
import { Effect, Fiber, Function, MutableRef, Option } from 'effect';

import type { ImageStore } from '#src/features/drafts/model/image-store.ts';
import { originalBytes } from '#src/features/results/lib/reference-original.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { assetOfBytes, type StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * The id of the reference the stores below answer.
 */
const ID = ImageIdSchema.make('reference-original');

/**
 * An image store whose original is the given asset, or missing when there is none; it holds no previews.
 */
const storeOf = (original: Option.Option<StoredAsset>): ImageStore => {
  return {
    get: () => {
      return Effect.succeed(original);
    },
    getPreview: Function.constant(Effect.succeedNone),
    put: Function.constant(Effect.void),
    putPreview: Function.constant(Effect.void),
    remove: Function.constant(Effect.void),
  };
};

describe('Reference original', () => {
  it.effect('reads the bytes of the stored original', () => {
    return Effect.gen(function* () {
      const bytes = Uint8Array.of(1, 2, 3);
      const read = yield* originalBytes(storeOf(Option.some(assetOfBytes(bytes, 'image/png'))), ID);

      assert.deepStrictEqual(read, bytes);
    });
  });

  it.effect('fails as not found when storage no longer holds the original', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(originalBytes(storeOf(Option.none()), ID));

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('cancels the fetched body when the read is interrupted before it consumed the body', () => {
    return Effect.gen(function* () {
      const cancelled = MutableRef.make(false);

      const body = new ReadableStream<Uint8Array>({
        cancel: () => {
          MutableRef.set(cancelled, true);
        },
      });

      const unread: StoredAsset = {
        ...assetOfBytes(Uint8Array.of(1), 'image/png'),
        body,
        readBytes: Effect.never,
      };

      const reading = yield* Effect.forkScoped(originalBytes(storeOf(Option.some(unread)), ID));
      yield* Effect.yieldNow;
      yield* Fiber.interrupt(reading);

      assert.isTrue(MutableRef.get(cancelled));
    });
  });
});
