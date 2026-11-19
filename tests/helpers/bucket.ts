import { Array, Effect, Function, MutableHashMap, MutableRef, Option, Predicate, Schema, String } from 'effect';
import { vi } from 'vite-plus/test';

import type { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import type { ObjectValue } from '@/shared/api/object-bucket';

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
 * A stored JSON record: its key and the schema it is persisted with.
 */
export interface StoredRecord<Type, Encoded> {
  readonly key: string;
  readonly schema: Schema.Codec<Type, Encoded>;
}

/**
 * Reads the JSON text of a stored object, failing the test when it is missing.
 */
const storedJsonText = (bucket: MemoryBucket, key: string) => {
  return Option.match(storedBytes(bucket, key), {
    onNone: () => {
      return Effect.die(`Missing stored object: ${key}`);
    },
    onSome: (data) => {
      return Effect.succeed(new TextDecoder().decode(data));
    },
  });
};

/**
 * Reads a stored record, decoded through the schema it is persisted with.
 */
export const storedJson = Effect.fn('storedJson')(function* <Type, Encoded>(bucket: MemoryBucket, record: StoredRecord<Type, Encoded>) {
  const text = yield* storedJsonText(bucket, record.key);

  return yield* Schema.decodeEffect(Schema.fromJsonString(record.schema))(text);
});

/**
 * Reads the persisted form of a stored record, checked against the encoded side of its schema.
 */
export const storedEncoded = Effect.fn('storedEncoded')(function* <Type, Encoded>(bucket: MemoryBucket, record: StoredRecord<Type, Encoded>) {
  const text = yield* storedJsonText(bucket, record.key);

  return yield* Schema.decodeEffect(Schema.fromJsonString(Schema.toEncoded(record.schema)))(text);
});

/**
 * Decodes stored bytes as text; an absent object reads as empty.
 */
export const storedText = (bucket: MemoryBucket, key: string) => {
  return Option.match(storedBytes(bucket, key), {
    onNone: Function.constant(''),
    onSome: (data) => {
      return new TextDecoder().decode(data);
    },
  });
};

/**
 * Stores the persisted form of a record, as Studio stores its records.
 */
export const storeJson = Effect.fn('storeJson')(function* <Type, Encoded>(bucket: MemoryBucket, record: StoredRecord<Type, Encoded>, value: Encoded) {
  const text = yield* Schema.encodeEffect(Schema.fromJsonString(Schema.toEncoded(record.schema)))(value);

  yield* Effect.promise(() => {
    return bucket.put(record.key, text);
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
 * Replaces the persisted form of a stored record with a revised copy, for example to simulate a concurrent writer.
 */
export const reviseJson = Effect.fn('reviseJson')(function* <Type, Encoded>(bucket: MemoryBucket, record: StoredRecord<Type, Encoded>, revise: (stored: NoInfer<Encoded>) => NoInfer<Encoded>) {
  const stored = yield* storedEncoded(bucket, record);
  const revised = revise(stored);
  yield* storeJson(bucket, record, revised);

  return revised;
});

/**
 * Every stored key under a prefix.
 */
export const keysUnder = (bucket: MemoryBucket, prefix: string) => {
  return Array.filter(storedKeys(bucket), String.startsWith(prefix));
};

/**
 * Decodes the JSON body of an intercepted write through the schema of the record it writes.
 */
export const writtenJson = <Type, Encoded>(call: PutCall, schema: Schema.Codec<Type, Encoded>) => {
  return Schema.decodeEffect(Schema.fromJsonString(schema))(writtenText(call.value));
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
