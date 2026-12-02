import { answerAlways, type ScriptedOperation } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, MutableRef, type Predicate } from 'effect';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * A scripted claim or save of generation records, run by the given repository write.
 */
type RecordWrite<Written> = ScriptedOperation<readonly [GenerationRecord], Operation<Written>>;

/**
 * A scripted repository write together with the real write it falls through to.
 */
interface HookedWrite<Written> {
  readonly operation: RecordWrite<Written>;
  readonly write: (record: GenerationRecord) => Operation<Written>;
}

/**
 * Selects the record whose write a hook surrounds.
 */
type RecordMatcher = Predicate.Predicate<GenerationRecord>;

/**
 * Whether a write is the first one that matches; every later write is not.
 */
const firstMatch = (matches: RecordMatcher) => {
  const isSpent = MutableRef.make(false);

  return (record: GenerationRecord) => {
    if (MutableRef.get(isSpent) || !matches(record)) {
      return false;
    }

    MutableRef.set(isSpent, true);

    return true;
  };
};

/**
 * Runs an action just before the first matching write reaches storage, as a concurrent request would.
 */
export const beforeFirstWrite = <Written, Result, Failure>({ operation, write }: HookedWrite<Written>, matches: RecordMatcher, action: Effect.Effect<Result, Failure>) => {
  const isFirst = firstMatch(matches);

  answerAlways(operation, (record) => {
    if (!isFirst(record)) {
      return write(record);
    }

    return action.pipe(Effect.orDie, Effect.andThen(write(record)));
  });
};

/**
 * Runs an action right after the first matching write reached storage, as a concurrent request would.
 */
export const afterFirstWrite = <Written, Result, Failure>({ operation, write }: HookedWrite<Written>, matches: RecordMatcher, action: Effect.Effect<Result, Failure>) => {
  const isFirst = firstMatch(matches);

  answerAlways(operation, (record) => {
    if (!isFirst(record)) {
      return write(record);
    }

    return write(record).pipe(Effect.tap(action.pipe(Effect.orDie)));
  });
};
