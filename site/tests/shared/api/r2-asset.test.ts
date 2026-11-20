import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Effect, Option } from 'effect';
import { expect } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { storeObject } from '#tests/helpers/bucket.ts';
import { responseBytes } from '#tests/helpers/response-bodies.ts';
import { asset } from '@/shared/api/r2-asset';
import { OperationError } from '@/shared/model/studio-failures';

/**
 * Stored object as the platform R2 binding returns it; a missing object fails the test.
 */
const r2Object = (bucket: MemoryBucket, key: string) => {
  const stored = Effect.promise(() => {
    return bucket.get(key);
  });

  return Effect.flatMap(stored, Effect.fromNullishOr);
};

describe('Native R2 image streams', () => {
  it.effect('passes through the original stream without wrapping it', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeObject(bucket, 'image', Uint8Array.of(1, 2, 3));
      const object = yield* r2Object(bucket, 'image');
      const stored = yield* Effect.flatMap(asset(Option.some(object)), Effect.fromOption);
      expect(stored.body).toBe(object.body);
    });
  });

  it.effect('leaves the original bytes available for HTTP delivery', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      const bytes = Uint8Array.of(1, 2, 3);
      yield* storeObject(bucket, 'image', bytes);
      const object = yield* r2Object(bucket, 'image');
      const stored = yield* Effect.flatMap(asset(Option.some(object)), Effect.fromOption);
      const { body } = stored;
      assertInstanceOf(body, ReadableStream);
      const delivered = yield* responseBytes(new Response(body));
      expect(delivered).toStrictEqual(bytes);
    });
  });

  it.effect('rejects an invalid platform body through the typed error channel', () => {
    return Effect.gen(function* () {
      const bucket = new MemoryBucket();
      yield* storeObject(bucket, 'image', Uint8Array.of(1));
      const object = yield* r2Object(bucket, 'image');
      const failure = yield* Effect.flip(asset(Option.some({ ...object, body: null })));
      expect(failure).toBeInstanceOf(OperationError);
    });
  });
});
