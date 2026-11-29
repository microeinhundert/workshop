import { Array, Effect, Function, MutableHashMap, Option, Schema, String } from 'effect';

import type { StoredBucket } from '#tests/helpers/scripted-bucket.ts';

/**
 * A stored JSON record: its key and the schema it is persisted with.
 */
interface StoredRecord<Type, Encoded> {
  readonly key: string;
  readonly schema: Schema.Codec<Type, Encoded>;
}

/**
 * Stored bytes of a key, or none when nothing is stored there.
 */
export const storedBytes = (bucket: StoredBucket, key: string): Option.Option<Uint8Array> => {
  return Option.map(MutableHashMap.get(bucket.objects, key), (stored) => {
    return stored.data;
  });
};

/**
 * Whether an object is stored under a key.
 */
export const isStored = (bucket: StoredBucket, key: string) => {
  return MutableHashMap.has(bucket.objects, key);
};

/**
 * Every stored key, in insertion order.
 */
export const storedKeys = (bucket: StoredBucket) => {
  return bucket.objects.pipe(MutableHashMap.keys, Array.fromIterable);
};

/**
 * Reads the JSON text of a stored object, failing the test when it is missing.
 */
const storedJsonText = (bucket: StoredBucket, key: string) => {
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
export const storedJson = Effect.fn('storedJson')(function* <Type, Encoded>(bucket: StoredBucket, record: StoredRecord<Type, Encoded>) {
  const text = yield* storedJsonText(bucket, record.key);

  return yield* Schema.decodeEffect(Schema.fromJsonString(record.schema))(text);
});

/**
 * Reads the persisted form of a stored record, checked against the encoded side of its schema.
 */
export const storedEncoded = Effect.fn('storedEncoded')(function* <Type, Encoded>(bucket: StoredBucket, record: StoredRecord<Type, Encoded>) {
  const text = yield* storedJsonText(bucket, record.key);

  return yield* record.schema.pipe(Schema.toEncoded, Schema.fromJsonString, Schema.decodeEffect)(text);
});

/**
 * Decodes stored bytes as text; an absent object reads as empty.
 */
export const storedText = (bucket: StoredBucket, key: string) => {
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
export const storeJson = Effect.fn('storeJson')(function* <Type, Encoded>(bucket: StoredBucket, record: StoredRecord<Type, Encoded>, value: Encoded) {
  const text = yield* record.schema.pipe(Schema.toEncoded, Schema.fromJsonString, Schema.encodeEffect)(value);

  yield* Effect.promise(() => {
    return bucket.put(record.key, text);
  });
});

/**
 * Writes an object through the bucket's Promise API as an Effect.
 */
export const storeObject = (bucket: StoredBucket, key: string, value: string | Uint8Array) => {
  return Effect.promise(() => {
    return bucket.put(key, value);
  });
};

/**
 * Deletes whatever is stored under a key.
 */
export const removeStored = (bucket: StoredBucket, key: string) => {
  return Effect.promise(() => {
    return bucket.delete(key);
  });
};

/**
 * Replaces the persisted form of a stored record with a revised copy, for example to simulate a concurrent writer.
 */
export const reviseJson = Effect.fn('reviseJson')(function* <Type, Encoded>(bucket: StoredBucket, record: StoredRecord<Type, Encoded>, revise: (stored: NoInfer<Encoded>) => NoInfer<Encoded>) {
  const stored = yield* storedEncoded(bucket, record);
  const revised = revise(stored);
  yield* storeJson(bucket, record, revised);

  return revised;
});

/**
 * Every stored key under a prefix.
 */
export const keysUnder = (bucket: StoredBucket, prefix: string) => {
  return Array.filter(storedKeys(bucket), String.startsWith(prefix));
};
