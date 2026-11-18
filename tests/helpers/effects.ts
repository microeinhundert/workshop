import { Effect, Result } from 'effect';

/** Unwraps a Result, rethrowing its typed failure so `rejects` assertions can inspect it. */
export const value = <Success, Failure extends Error>(result: Result.Result<Success, Failure>): Success => {
  if (Result.isFailure(result)) {
    throw result.failure;
  }
  return result.success;
};

/** Runs an Effect at the test boundary, retaining the typed failure as the rejection. */
export const run = async <Success, Failure extends Error>(effect: Effect.Effect<Success, Failure>): Promise<Success> => {
  return value(await Effect.runPromise(Effect.result(effect)));
};
