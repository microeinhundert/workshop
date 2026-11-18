import { Array, Effect, MutableHashMap, MutableRef, Option, Predicate, type Schema, String } from 'effect';
import { vi } from 'vite-plus/test';

import type { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import type { ObjectValue } from '@/shared/api/object-bucket';

import { decodeJson, encodeJson, type WireValue } from './wire.ts';

/**
 * Arguments of one `MemoryBucket.put` call.
 */
export interface PutCall {
  readonly key: string;
  readonly options: Parameters<MemoryBucket['put']>[2];
  readonly value: ObjectValue;
}

/**
 * Decides whether a write is the one a test intercepts.
 */
type PutMatcher = (call: PutCall) => Effect.Effect<boolean, Schema.SchemaError>;

/**
 * Text of a written value; bytes are decoded as UTF-8.
 */
const writtenText = (value: ObjectValue) => {
  if (Predicate.isString(value)) {
    return value;
  }

  return new TextDecoder().decode(value);
};

/**
 * Stored bytes of a key, or none when nothing is stored there.
 */
export const storedBytes = (bucket: MemoryBucket, key: string): Option.Option<Uint8Array> => {
  return Option.map(MutableHashMap.get(bucket.objects, key), (stored) => {
    return stored.data;
  });
};

/**
 * Whether an object is stored under a key.
 */
export const isStored = (bucket: MemoryBucket, key: string) => {
  return MutableHashMap.has(bucket.objects, key);
};

/**
 * Every stored key, in insertion order.
 */
export const storedKeys = (bucket: MemoryBucket) => {
  return Array.fromIterable(MutableHashMap.keys(bucket.objects));
};

/**
 * Reads a stored JSON object, failing the test when it is missing.
 */
export const storedJson = Effect.fn('storedJson')(function* (bucket: MemoryBucket, key: string) {
  const stored = yield* Effect.promise(() => {
    return bucket.get(key);
  });

  if (stored === null) {
    return yield* Effect.die(`Missing stored object: ${key}`);
  }

  const record: any = yield* Effect.promise(() => {
    return stored.json();
  });

  return record;
});

/**
 * Decodes stored bytes as text; an absent object reads as empty.
 */
export const storedText = (bucket: MemoryBucket, key: string) => {
  return Option.match(storedBytes(bucket, key), {
    onNone: () => {
      return '';
    },
    onSome: (data) => {
      return new TextDecoder().decode(data);
    },
  });
};

/**
 * Stores a JSON record under a key, as Studio stores its records.
 */
export const storeJson = Effect.fn('storeJson')(function* (bucket: MemoryBucket, key: string, record: WireValue) {
  const text = yield* encodeJson(record);

  yield* Effect.promise(() => {
    return bucket.put(key, text);
  });
});

/**
 * Deletes whatever is stored under a key.
 */
export const removeStored = (bucket: MemoryBucket, key: string) => {
  return Effect.promise(() => {
    return bucket.delete(key);
  });
};

/**
 * Replaces a stored JSON object with a revised copy, for example to simulate a legacy or concurrent record.
 */
export const reviseJson = Effect.fn('reviseJson')(function* (bucket: MemoryBucket, key: string, revise: (record: any) => any) {
  const stored = yield* storedJson(bucket, key);
  const record = revise(stored);
  yield* storeJson(bucket, key, record);

  return record;
});

/**
 * Every stored key under a prefix.
 */
export const keysUnder = (bucket: MemoryBucket, prefix: string) => {
  return Array.filter(storedKeys(bucket), String.startsWith(prefix));
};

/**
 * Parses the JSON body of an intercepted write.
 */
export const writtenJson = (call: PutCall): Effect.Effect<any, Schema.SchemaError> => {
  return decodeJson(writtenText(call.value));
};

/**
 * Wraps a matcher so it holds only for the first write it matches.
 */
const firstMatch = (matches: PutMatcher) => {
  const isSpent = MutableRef.make(false);

  return Effect.fn('firstMatch')(function* (call: PutCall) {
    const isMatch = yield* matches(call);

    if (MutableRef.get(isSpent) || !isMatch) {
      return false;
    }

    MutableRef.set(isSpent, true);

    return true;
  });
};

/**
 * Runs an action just before the first matching write lands; later writes, including the action's own, pass through.
 */
export const beforeFirstPut = <Result, Failure>(bucket: MemoryBucket, matches: PutMatcher, action: Effect.Effect<Result, Failure>) => {
  const put = bucket.put.bind(bucket);
  const isFirst = firstMatch(matches);

  return vi.spyOn(bucket, 'put').mockImplementation((key, value, options) => {
    return Effect.runPromise(
      Effect.gen(function* () {
        if (yield* isFirst({ key, options, value })) {
          yield* action;
        }

        return yield* Effect.promise(() => {
          return put(key, value, options);
        });
      }),
    );
  });
};

/**
 * Runs an action right after the first matching write lands; later writes, including the action's own, pass through.
 */
export const afterFirstPut = <Result, Failure>(bucket: MemoryBucket, matches: PutMatcher, action: Effect.Effect<Result, Failure>) => {
  const put = bucket.put.bind(bucket);
  const isFirst = firstMatch(matches);

  return vi.spyOn(bucket, 'put').mockImplementation((key, value, options) => {
    return Effect.runPromise(
      Effect.gen(function* () {
        const written = yield* Effect.promise(() => {
          return put(key, value, options);
        });

        if (yield* isFirst({ key, options, value })) {
          yield* action;
        }

        return written;
      }),
    );
  });
};
