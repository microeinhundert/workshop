import { assert, describe, it } from '@effect/vitest';
import { Cause, Effect, Exit, Fiber, MutableRef, Option } from 'effect';

import { asset } from '#src/shared/api/r2-asset.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { storeObject } from '#tests/helpers/bucket.ts';
import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';

/**
 * Stores the bytes as an image in a fresh bucket and reads the object back as the platform R2 binding returns it; a
 * missing object fails the test.
 */
const storedImage = Effect.fnUntraced(function* (bytes: Uint8Array) {
  const bucket = new MemoryBucket();
  yield* storeObject(bucket, 'image', bytes);

  const stored = yield* Effect.promise(() => {
    return bucket.get('image');
  });

  return yield* Effect.fromNullishOr(stored);
});

describe('Native R2 image streams', () => {
  it.effect('passes through the original stream without wrapping it', () => {
    return Effect.gen(function* () {
      const object = yield* storedImage(Uint8Array.of(1, 2, 3));

      const stored = yield* Effect.flatMap(asset(Option.some(object)), Effect.fromOption);

      assert.strictEqual(stored.body, object.body);
    });
  });

  it.effect('leaves the original bytes available for HTTP delivery', () => {
    return Effect.gen(function* () {
      const bytes = Uint8Array.of(1, 2, 3);
      const object = yield* storedImage(bytes);

      const { body } = yield* Effect.flatMap(asset(Option.some(object)), Effect.fromOption);

      assert.instanceOf(body, ReadableStream);

      const delivered = yield* Effect.promise(() => {
        return new Response(body).bytes();
      });

      assert.deepStrictEqual(delivered, bytes);
    });
  });

  it.effect('rejects an invalid platform body through the typed error channel', () => {
    return Effect.gen(function* () {
      const object = yield* storedImage(Uint8Array.of(1));

      const failure = yield* Option.some({
        ...object,
        body: null,
      }).pipe(asset, Effect.flip);

      assert.instanceOf(failure, OperationError);
    });
  });

  it.effect('reads the whole body into bytes', () => {
    return Effect.gen(function* () {
      const bytes = Uint8Array.of(1, 2, 3, 4);
      const object = yield* storedImage(bytes);
      const stored = yield* Effect.flatMap(asset(Option.some(object)), Effect.fromOption);

      const read = yield* stored.readBytes;

      assert.deepStrictEqual(read, bytes);
    });
  });

  it.effect('reads a ranged body by the length of its range, cut at the object end', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeObject(bucket, 'image', Uint8Array.of(1, 2, 3, 4, 5));

      const range = {
        length: 4,
        offset: 3,
      };

      const found = yield* Effect.promise(() => {
        return bucket.get('image', {
          range,
        });
      });

      const object = yield* Effect.fromNullishOr(found);
      const stored = yield* Effect.flatMap(asset(Option.some(object), range), Effect.fromOption);

      const read = yield* stored.readBytes;

      assert.deepStrictEqual(read, Uint8Array.of(4, 5));
    });
  });

  it.effect('reads nothing for a range that starts past the object end', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeObject(bucket, 'image', Uint8Array.of(1, 2));

      const range = {
        length: 4,
        offset: 5,
      };

      const found = yield* Effect.promise(() => {
        return bucket.get('image', {
          range,
        });
      });

      const object = yield* Effect.fromNullishOr(found);
      const stored = yield* Effect.flatMap(asset(Option.some(object), range), Effect.fromOption);

      const read = yield* stored.readBytes;

      assert.deepStrictEqual(read, new Uint8Array());
    });
  });

  it.effect('cancels the body stream when a read is interrupted', () => {
    return Effect.gen(function* () {
      const cancelled = MutableRef.make(false);

      const body = new ReadableStream<Uint8Array>({
        cancel: () => {
          MutableRef.set(cancelled, true);
        },
      });

      const stored = yield* Effect.flatMap(
        asset(
          Option.some({
            arrayBuffer: () => {
              return Promise.resolve(new ArrayBuffer(0));
            },
            body,
            etag: 'etag',
            size: 0,
            text: () => {
              return Promise.resolve('');
            },
          }),
        ),
        Effect.fromOption,
      );

      const reading = yield* Effect.forkScoped(stored.readBytes);
      yield* Effect.yieldNow;
      yield* Fiber.interrupt(reading);

      assert.isTrue(MutableRef.get(cancelled));
    });
  });

  it.effect('fails with the adapter error when the body is not the size its object reports', () => {
    return Effect.gen(function* () {
      const object = yield* storedImage(Uint8Array.of(1, 2, 3));

      const stored = yield* Effect.flatMap(
        asset(
          Option.some({
            ...object,
            size: 5,
          }),
        ),
        Effect.fromOption,
      );

      const failure = yield* Effect.flip(stored.readBytes);

      assert.instanceOf(failure, OperationError);
    });
  });

  it.effect('ends an interrupted read at once even when the body never settles its cancel', () => {
    return Effect.gen(function* () {
      const body = new ReadableStream<Uint8Array>({
        cancel: () => {
          return Promise.withResolvers<void>().promise;
        },
      });

      const stored = yield* Effect.flatMap(
        asset(
          Option.some({
            arrayBuffer: () => {
              return Promise.resolve(new ArrayBuffer(0));
            },
            body,
            etag: 'etag',
            size: 0,
            text: () => {
              return Promise.resolve('');
            },
          }),
        ),
        Effect.fromOption,
      );

      const reading = yield* Effect.forkScoped(stored.readBytes);
      yield* Effect.yieldNow;
      yield* Fiber.interrupt(reading);

      const exit = yield* Fiber.await(reading);

      assert.isTrue(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause));
    });
  });
});
