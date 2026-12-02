import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, MutableRef, Predicate, Schema } from 'effect';

import type { ObjectValue, ObjectVersion } from '#src/shared/api/object-bucket.ts';
import type { MemoryBucket } from '#tests/helpers/memory-bucket.ts';
import type { ScriptedBucket } from '#tests/helpers/scripted-bucket.ts';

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
 * What a `MemoryBucket.put` call resolves to.
 */
type Written = null | ObjectVersion;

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
 * Scripts the bucket's writes with an interception that receives each write's arguments and the write itself.
 * The bucket's `put` is the Promise API of R2, so the intercepting Effect is handed back to it as a Promise.
 */
const interceptPuts = <Failure>(bucket: ScriptedBucket, intercept: (call: PutCall, write: Effect.Effect<Written>) => Effect.Effect<Written, Failure>) => {
  answerAlways(bucket.puts, (key, value, options) => {
    const write = Effect.promise(() => {
      return bucket.stored.put(key, value, options);
    });

    return Effect.runPromise(
      intercept(
        {
          key,
          options,
          value,
        },
        write,
      ),
    );
  });
};

/**
 * Decodes the JSON body of an intercepted write through the schema of the record it writes.
 */
export const writtenJson = <Type, Encoded>(call: PutCall, schema: Schema.Codec<Type, Encoded>) => {
  return Schema.decodeEffect(Schema.fromJsonString(schema))(writtenText(call.value));
};

/**
 * Runs an action just before the first matching write lands; later writes, including the action's own, pass through.
 */
export const beforeFirstPut = <Result, Failure>(bucket: ScriptedBucket, matches: PutMatcher, action: Effect.Effect<Result, Failure>) => {
  const isFirst = firstMatch(matches);

  interceptPuts(
    bucket,
    Effect.fnUntraced(function* (call: PutCall, write: Effect.Effect<Written>) {
      if (yield* isFirst(call)) {
        yield* action;
      }

      return yield* write;
    }),
  );
};

/**
 * Runs an action right after the first matching write lands; later writes, including the action's own, pass through.
 */
export const afterFirstPut = <Result, Failure>(bucket: ScriptedBucket, matches: PutMatcher, action: Effect.Effect<Result, Failure>) => {
  const isFirst = firstMatch(matches);

  interceptPuts(
    bucket,
    Effect.fnUntraced(function* (call: PutCall, write: Effect.Effect<Written>) {
      const written = yield* write;

      if (yield* isFirst(call)) {
        yield* action;
      }

      return written;
    }),
  );
};
