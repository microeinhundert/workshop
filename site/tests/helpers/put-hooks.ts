import { Effect, MutableRef, Predicate, Schema } from 'effect';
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
