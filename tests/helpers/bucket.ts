import { Array, MutableHashMap, MutableRef, Option, Predicate, Schema, String } from 'effect';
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
type PutMatcher = (call: PutCall) => boolean | Promise<boolean>;

/**
 * Parses JSON text into an untyped record that tests probe field by field.
 */
const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

/**
 * Encodes a record as the JSON text Studio stores.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Json));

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
export const storedJson = async (bucket: MemoryBucket, key: string): Promise<any> => {
  const stored = await bucket.get(key);

  if (stored === null) {
    throw new Error(`Missing stored object: ${key}`);
  }

  return await stored.json();
};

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
 * Replaces a stored JSON object with a revised copy, for example to simulate a legacy or concurrent record.
 */
export const reviseJson = async (bucket: MemoryBucket, key: string, revise: (record: any) => any): Promise<any> => {
  const record = revise(await storedJson(bucket, key));
  await bucket.put(key, encodeJson(record));

  return record;
};

/**
 * Every stored key under a prefix.
 */
export const keysUnder = (bucket: MemoryBucket, prefix: string) => {
  return Array.filter(storedKeys(bucket), String.startsWith(prefix));
};

/**
 * Parses the JSON body of an intercepted write.
 */
export const writtenJson = (call: PutCall): any => {
  return decodeJson(writtenText(call.value));
};

/**
 * Wraps a matcher so it holds only for the first write it matches.
 */
const firstMatch = (matches: PutMatcher) => {
  const isSpent = MutableRef.make(false);

  return async (call: PutCall) => {
    const isMatch = await matches(call);

    if (MutableRef.get(isSpent) || !isMatch) {
      return false;
    }

    MutableRef.set(isSpent, true);

    return true;
  };
};

/**
 * Runs an action just before the first matching write lands; later writes, including the action's own, pass through.
 */
export const beforeFirstPut = <Result>(bucket: MemoryBucket, matches: PutMatcher, action: () => Promise<Result>) => {
  const put = bucket.put.bind(bucket);
  const isFirst = firstMatch(matches);

  return vi.spyOn(bucket, 'put').mockImplementation(async (key, value, options) => {
    if (await isFirst({ key, options, value })) {
      await action();
    }

    return await put(key, value, options);
  });
};

/**
 * Runs an action right after the first matching write lands; later writes, including the action's own, pass through.
 */
export const afterFirstPut = <Result>(bucket: MemoryBucket, matches: PutMatcher, action: () => Promise<Result>) => {
  const put = bucket.put.bind(bucket);
  const isFirst = firstMatch(matches);

  return vi.spyOn(bucket, 'put').mockImplementation(async (key, value, options) => {
    const written = await put(key, value, options);

    if (await isFirst({ key, options, value })) {
      await action();
    }

    return written;
  });
};
